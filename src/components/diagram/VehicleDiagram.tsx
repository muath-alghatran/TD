"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { PartShape } from "@/components/parts/PartShape";
import type { DiagramZoneId } from "@/data/part-types";
import type { BodyType } from "@/lib/data/vehicles";
import { diagramBody } from "@/lib/diagram/bodies";
import { HOME_VIEW, nearestPin, viewBoxAttr, viewToReveal, type Point, type View } from "@/lib/diagram/camera";
import { VB } from "@/lib/diagram/model";
import { renderCar } from "@/lib/diagram/render";
import { partCount, zoneAnchor, zoneFromHash, zonesWithParts, type ZoneWithParts } from "@/lib/diagram/zone-parts";
import { DIAGRAM_LAYERS, zoneById, type DiagramLayerId, type DiagramZone } from "@/lib/diagram/zones";
import { useHydrated } from "@/lib/local-store";
import { DiagramStateStyle } from "./DiagramStateStyle";
import { createStageController, type StageController } from "./stage-controller";
import { createTrayFollower, type TrayFollower } from "./tray-follower";

/** قطعة منشورة لها نقطة في المخطط. اسمها من بيانات الموقع */
export interface DiagramPart {
  key: string;
  name: string;
  zone_id: DiagramZoneId;
}

export interface VehicleDiagramProps {
  /** أي الرسومات العشرة */
  body: BodyType;
  /** اسم نوع الهيكل، مثل «سيدان متوسطة» */
  bodyLabel: string;
  /** سيارة العميل، مثل «تويوتا كامري 2017-2024». بدونها يُكتب اسم الهيكل */
  carLabel?: string | null;
  /** أنواع القطع المنشورة التي لها نقطة */
  parts: readonly DiagramPart[];
  /** بداية رابط صفحة القطعة: بطاقة القطعة تفتح partHrefBase + key */
  partHrefBase?: string;
  /** صورة حقيقية للجيل. معها يظهر تبديل «صورة / مخطط» فوق الرسم */
  image?: { src: string; alt: string } | null;
}

const HOME_VIEWBOX = viewBoxAttr(HOME_VIEW);
const HINT = { idle: "اضغط رقم النقطة وتطلع قطعها.", zone: "اضغط القطعة أو بطاقتها." } as const;
const ZONES_ID = "dg-zones";
const NO_PARTS: readonly DiagramPart[] = [];

interface Selection {
  layer: DiagramLayerId;
  zone: DiagramZoneId | null;
  part: string | null;
}

/** أين يذهب التركيز بعد فتح نقطة أو إغلاقها */
type FocusTarget = "heading" | { tab: DiagramZoneId; reveal: boolean };

/** آخر ما يحتاجه محرّك الرسم ومؤقت الشريط من حالة المكوّن */
interface Latest {
  zone: DiagramZoneId | null;
  photo: boolean;
  scene: ReturnType<typeof renderCar>["scene"];
  tapPin: (px: Point, view: View, k: number) => boolean;
  followTray: (key: string) => void;
}

/*
 * النقطة المفتوحة في الرابط (#dg-z7): تُكتب بـreplaceState فلا تدخل سجل التصفح ولا تحرّك الصفحة، ومن فتح
 * صفحة قطعة ثم رجع يجد نقطته مفتوحة. replaceState لا يطلق hashchange، فالكتابة تبلّغ المشتركين بنفسها.
 */
const hashListeners = new Set<() => void>();
function subscribeHash(onChange: () => void): () => void {
  hashListeners.add(onChange);
  window.addEventListener("hashchange", onChange);
  return () => {
    hashListeners.delete(onChange);
    window.removeEventListener("hashchange", onChange);
  };
}
const readHashZone = (): DiagramZoneId | null => zoneFromHash(window.location.hash);
const noHashZone = (): null => null;

/** يكتب النقطة المفتوحة في الرابط أو يزيلها، ويبقي المسار والاستعلام. أي جزء آخر بعد # (مثل ‎#sys-electrical) لا يُمس عند الإزالة */
function writeHashZone(zone: DiagramZoneId | null): void {
  if (zoneFromHash(window.location.hash) === zone) return;
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, "", pathname + search + (zone ? "#" + zoneAnchor(zone) : ""));
  hashListeners.forEach((notify) => notify());
}

/*
 * آخر رجوع أو تقدّم في سجل المتصفح. المخطط الذي يُركَّب بعده مباشرة رجع له العميل (من صفحة قطعة مثلاً)،
 * فيبقى موضع التمرير الذي يستعيده المتصفح ولا يُسحب الرسم إلى الشاشة. وحين يركّب React الصفحة داخل
 * حدث popstate نفسه (قبل هذا المستمع) يُسحب الرسم، ثم يعيد المتصفح الموضع المحفوظ بعد الحدث: النتيجة واحدة.
 */
const RETURN_WINDOW_MS = 2000;
let traversedAt = Number.NEGATIVE_INFINITY;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    traversedAt = performance.now();
  });
}

/** موضع عنصر فوق الرسم كنسبة من اللوحة: قبل تشغيل JavaScript، والرسم كامل */
function homeSpot(at: readonly [number, number]): { left: string; top: string } {
  return { left: ((at[0] / VB.w) * 100).toFixed(3) + "%", top: ((at[1] / VB.h) * 100).toFixed(3) + "%" };
}

const BACK_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="m9 6 6 6-6 6" />
  </svg>
);

/** محتوى زر النقطة: رقمها واسمها وعدد قطعها */
function ZoneTabBody({ zone, count }: { zone: DiagramZone; count: number }) {
  const { n, word } = partCount(count);
  return (
    <>
      <span className="zone-tab-n" aria-hidden="true">
        {zone.n}
      </span>
      <span className="zone-tab-text">
        <span className="zone-tab-name">{zone.name}</span>
        <span className="zone-tab-count">
          {n !== null ? (
            <>
              <span className="num">{n}</span>{" "}
            </>
          ) : null}
          {word}
        </span>
      </span>
    </>
  );
}

/** بدون JavaScript: قائمة قطع كل نقطة من الخادم، تظهر حين يصلها رابط زر النقطة (:target) */
function StaticZones({ zones, partHrefBase }: { zones: readonly ZoneWithParts<DiagramPart>[]; partHrefBase: string }) {
  return (
    <div className="dg-static">
      {zones.map(({ zone, parts }) =>
        parts.length ? (
          <section key={zone.id} className="dg-static-zone" id={zoneAnchor(zone.id)} aria-labelledby={zoneAnchor(zone.id) + "-title"}>
            <div className="parts-head">
              <a className="back" href={"#" + ZONES_ID}>
                {BACK_ICON}
                كل النقاط
              </a>
              <h3 id={zoneAnchor(zone.id) + "-title"}>{zone.name}</h3>
            </div>
            <ul className="dg-static-list">
              {parts.map((part) => (
                <li key={part.key}>
                  <a href={partHrefBase + part.key}>{part.name}</a>
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </div>
  );
}

/**
 * مخطط السيارة التفاعلي (برومت v2.0، القسم 5): رسم جانبي تقني للهيكل، خمس طبقات وعشر نقاط، والضغط على
 * نقطة يكبّر عليها ويعرض قطعها بأشكالها. مطابق للنموذج المرجعي docs/design/v2/vehicle-diagram.html.
 *
 * الحالة ثلاث سمات على الجذر (data-layer و data-zone و data-part) والتلوين كله CSS يقرأها. الرسم وما
 * فوقه زخرفيان، وعناصر التحكم أزرار حقيقية: الطبقات، والنقاط تحت الرسم، وبطاقات القطع، والتكبير.
 * الكاميرا يحرّكها stage-controller مباشرة في DOM. بدون JavaScript يبقى الرسم كاملاً من الخادم،
 * وأزرار النقاط روابط لقوائم قطعها داخل المكوّن.
 */
export function VehicleDiagram({ body, bodyLabel, carLabel, parts, partHrefBase = "/parts/", image }: VehicleDiagramProps) {
  const titleId = useId();
  const hydrated = useHydrated();
  const { svg, scene } = useMemo(() => renderCar(diagramBody(body)), [body]);
  const svgHtml = useMemo(() => ({ __html: svg }), [svg]);
  const zones = useMemo(() => zonesWithParts(parts), [parts]);

  const [sel, setSel] = useState<Selection>({ layer: "all", zone: null, part: null });
  const [photoChosen, setPhotoChosen] = useState(false);
  const photo = photoChosen && !!image;

  // هيكل جديد: الرسم يرجع كاملاً بلا نقطة ولا قطعة، والطبقة المختارة تبقى
  const [shownBody, setShownBody] = useState(body);
  if (shownBody !== body) {
    setShownBody(body);
    setSel((s) => ({ layer: s.layer, zone: null, part: null }));
  }

  // رابط النقطة (#dg-z7): هو نفسه رابط زرها بدون JavaScript، فمن ضغطه قبل اكتمال التحميل يكمل من مكانه.
  // الرابط إذا تغيّر من خارج المكوّن (رابط مباشر، رجوع، تعديل يدوي) يفتح نقطته أو يغلق المفتوحة. وما
  // كتبه المكوّن نفسه يطابق النقطة المفتوحة فلا يُعاد تطبيقه، فتبقى القطعة المختارة والكاميرا مكانهما.
  const hashZone = useSyncExternalStore(subscribeHash, readHashZone, noHashZone);
  const [seenHash, setSeenHash] = useState<DiagramZoneId | null>(null);
  const [linkJump, setLinkJump] = useState(0);
  if (hashZone !== seenHash) {
    setSeenHash(hashZone);
    if (hashZone !== sel.zone) {
      if (!hashZone) {
        setSel((s) => ({ layer: s.layer, zone: null, part: null }));
        setLinkJump((n) => n + 1);
      } else if (zones.some((z) => z.zone.id === hashZone && z.parts.length > 0)) {
        setSel((s) => ({ layer: s.layer !== "all" && zoneById(hashZone).layer !== s.layer ? zoneById(hashZone).layer : s.layer, zone: hashZone, part: null }));
        setPhotoChosen(false);
        setLinkJump((n) => n + 1);
      }
    }
  }

  const open = sel.zone ? (zones.find((z) => z.zone.id === sel.zone) ?? null) : null;
  const openParts = open ? open.parts : NO_PARTS;
  const selected = sel.part ? (openParts.find((p) => p.key === sel.part) ?? null) : null;

  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const overRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomInRef = useRef<HTMLButtonElement>(null);
  const zoomOutRef = useRef<HTMLButtonElement>(null);
  const resetRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const trayRef = useRef<HTMLUListElement>(null);
  const ctrlRef = useRef<StageController | null>(null);
  const latest = useRef<Latest | null>(null);
  const followerRef = useRef<TrayFollower | null>(null);
  const focusAfter = useRef<FocusTarget | null>(null);
  const mounted = useRef(false);

  /* ————— الحالة ————— */
  function selectLayer(id: DiagramLayerId): void {
    if (sel.zone && id !== "all" && zoneById(sel.zone).layer !== id) {
      setSel({ layer: id, zone: null, part: null });
      ctrlRef.current?.animateTo(HOME_VIEW);
    } else setSel({ ...sel, layer: id });
  }

  function closeZone(byKeyboard: boolean): void {
    if (!sel.zone) return;
    focusAfter.current = { tab: sel.zone, reveal: byKeyboard };
    setSel({ ...sel, zone: null, part: null });
    ctrlRef.current?.animateTo(HOME_VIEW);
  }

  function openZone(id: DiagramZoneId): void {
    if (id === sel.zone) {
      closeZone(false);
      return;
    }
    const layer = zoneById(id).layer;
    focusAfter.current = "heading";
    setSel({ layer: sel.layer !== "all" && layer !== sel.layer ? layer : sel.layer, zone: id, part: null });
    setPhotoChosen(false);
    ctrlRef.current?.animateTo(scene.frames[id]);
  }

  function selectPart(key: string, fromTray = false): void {
    if (!sel.zone) return;
    const next = key === sel.part && !fromTray ? null : key;
    setSel({ ...sel, part: next });
    const ctrl = ctrlRef.current;
    if (!next || !ctrl) return;
    // القطعة خارج الإطار: الكاميرا تنتقل لها
    const pin = scene.pins[sel.zone + ":" + next];
    const target = pin ? viewToReveal(ctrl.view(), pin) : null;
    if (target) ctrl.animateTo(target);
    // البطاقة التي اختيرت من الرسم تتوسط الشريط على الجوال
    if (!fromTray && trayRef.current) followerRef.current?.centre(trayRef.current, next);
  }

  /** على الجوال: البطاقة الأقرب لوسط الشريط تضيء موضعها في الرسم */
  function followTray(key: string): void {
    if (sel.zone && key !== sel.part) selectPart(key, true);
  }

  function onTrayScroll(): void {
    if (trayRef.current) followerRef.current?.scrolled(trayRef.current, (key) => latest.current?.followTray(key));
  }

  /** ضغطة على الرسم والنقطة مفتوحة: أقرب دبوس قطعة */
  function tapPin(px: Point, view: View, k: number): boolean {
    const zone = sel.zone;
    if (!zone) return false;
    const pins = openParts.flatMap((p) => {
      const at = scene.pins[zone + ":" + p.key];
      return at ? [[p.key, at] as const] : [];
    });
    const best = nearestPin(pins, px, view, k);
    if (!best) return false;
    selectPart(best);
    return true;
  }

  function showPhoto(): void {
    setPhotoChosen(true);
    if (sel.zone) setSel({ ...sel, zone: null, part: null });
    ctrlRef.current?.jumpTo(HOME_VIEW);
  }

  function onKeyDown(e: KeyboardEvent<HTMLElement>): void {
    if (e.key !== "Escape" || !sel.zone || e.defaultPrevented) return;
    e.preventDefault();
    closeZone(true);
  }

  /* ————— محرّك الرسم ————— */
  useLayoutEffect(() => {
    latest.current = { zone: sel.zone, photo, scene, tapPin, followTray };
  });

  useLayoutEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    const over = overRef.current;
    const zoomIn = zoomInRef.current;
    const zoomOut = zoomOutRef.current;
    const reset = resetRef.current;
    if (!root || !stage || !over || !zoomIn || !zoomOut || !reset) return;
    const ctrl = createStageController(
      { root, stage, over, svg: () => svgRef.current, zoomIn, zoomOut, reset },
      {
        tapPin: (px, view, k) => latest.current?.tapPin(px, view, k) ?? false,
        zoneOpen: () => !!latest.current?.zone,
        enabled: () => !latest.current?.photo,
      },
    );
    const follower = createTrayFollower();
    ctrlRef.current = ctrl;
    followerRef.current = follower;
    return () => {
      ctrl.destroy();
      follower.cancel();
      ctrlRef.current = null;
      followerRef.current = null;
    };
  }, []);

  // الهيكل الجديد يبدأ من الرسم كاملاً
  useLayoutEffect(() => {
    ctrlRef.current?.jumpTo(HOME_VIEW);
  }, [body]);

  // النقطة التي فتحها الرابط أو أغلقها: الكاميرا عند إطارها (أو الرسم كاملاً) بلا حركة
  useLayoutEffect(() => {
    const now = latest.current;
    if (!now) return;
    ctrlRef.current?.jumpTo(now.zone ? now.scene.frames[now.zone] : HOME_VIEW);
    // رابط فتح نقطة (رابط مباشر عند تحميل الصفحة أو بعده، أو تعديل يدوي): الرسم يدخل الشاشة، فالمخطط
    // آخر الصفحة ومرساة المتصفح تقع على قائمة نسخة الخادم التي تُستبدل. الاستثناء الرجوع لصفحة سبق
    // فتحها: المخطط يُركَّب من جديد والمتصفح يستعيد موضع التمرير، فلا يُمس.
    const returned = !mounted.current && performance.now() - traversedAt < RETURN_WINDOW_MS;
    if (now.zone && !returned) stageRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [linkJump]);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // النقطة المفتوحة تُكتب في الرابط مع كل تغيّر لها، أياً كان سببه (زر، بالون، Escape، طبقة أخرى، هيكل جديد)
  const urlZone = useRef(sel.zone);
  useEffect(() => {
    if (urlZone.current === sel.zone) return;
    urlZone.current = sel.zone;
    writeHashZone(sel.zone);
  }, [sel.zone]);

  // بعد كل تغيير في ما فوق الرسم: مواضع البالونات والدبابيس والتسمية من المشهد
  useLayoutEffect(() => {
    if (hydrated) ctrlRef.current?.sync(scene, sel.zone, sel.part);
  }, [hydrated, scene, sel.zone, sel.part]);

  // التركيز: فتح النقطة ينقله لعنوان قطعها، وإغلاقها يرجعه لزرها
  useEffect(() => {
    const want = focusAfter.current;
    focusAfter.current = null;
    if (!want) return;
    if (want === "heading") {
      headingRef.current?.focus({ preventScroll: true });
      // على الجوال قائمة النقاط أطول من الشاشة، فمن ضغط نقطة في آخرها يكون الرسم فوق الشاشة ولا يرى
      // التكبير. الرسم يدخل الشاشة بأقرب تمرير، وإذا كان ظاهراً كله لا يتحرك شيء.
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      stageRef.current?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: calm ? "auto" : "smooth" });
      return;
    }
    const tabs = Array.from(rootRef.current?.querySelectorAll<HTMLElement>("button.zone-tab") ?? []).filter((el) => !el.hidden);
    const tab = tabs.find((el) => el.dataset.zone === want.tab) ?? tabs[0];
    if (!tab) return;
    tab.focus({ preventScroll: true });
    if (want.reveal) tab.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [sel.zone]);

  return (
    <section
      ref={rootRef}
      className="steel block dg tdd"
      aria-labelledby={titleId}
      data-layer={sel.layer}
      data-zone={sel.zone ?? undefined}
      data-part={selected ? selected.key : undefined}
      data-focus={sel.zone || sel.layer !== "all" ? "1" : undefined}
      onKeyDown={onKeyDown}
    >
      <DiagramStateStyle />
      <div className="dg-head">
        <h2 id={titleId}>مخطط السيارة</h2>
        <span className="dg-car">{carLabel || bodyLabel}</span>
      </div>
      <div className="dg-layers" role="group" aria-label="طبقات المخطط">
        {DIAGRAM_LAYERS.map((layer) => (
          <button key={layer.id} type="button" className="chip" data-layer={layer.id} aria-pressed={layer.id === sel.layer} onClick={() => selectLayer(layer.id)}>
            {layer.name}
          </button>
        ))}
      </div>
      <div className="dg-grid">
        <div className="dg-main">
          {image ? (
            <div className="dg-view" role="group" aria-label="طريقة العرض">
              <button type="button" aria-pressed={photo} onClick={showPhoto}>
                صورة
              </button>
              <button type="button" aria-pressed={!photo} onClick={() => setPhotoChosen(false)}>
                مخطط
              </button>
            </div>
          ) : null}
          <div ref={stageRef} className="dg-stage" data-view={photo ? "photo" : undefined}>
            <svg
              key={body}
              ref={svgRef}
              className="car is-in"
              viewBox={HOME_VIEWBOX}
              aria-hidden="true"
              focusable="false"
              // نص يولّده src/lib/diagram/render.ts من مواصفات الهيكل في المستودع، لا مدخلات مستخدم
              dangerouslySetInnerHTML={svgHtml}
            />
            <div ref={overRef} className="dg-over" aria-hidden="true">
              {zones.map(({ zone, parts: zoneParts }) => (
                <button
                  key={zone.id}
                  type="button"
                  className="bal"
                  tabIndex={-1}
                  data-zone={zone.id}
                  data-s={zoneParts.length === 0 ? "off" : sel.layer === "all" ? undefined : zone.layer === sel.layer ? "on" : "off"}
                  style={hydrated ? undefined : homeSpot(scene.balloons[zone.id])}
                  onClick={() => openZone(zone.id)}
                >
                  <i>{zone.n}</i>
                </button>
              ))}
              <div className="scale-lb" style={hydrated ? undefined : homeSpot(scene.scaleLabel)}>
                <span>
                  <span className="num">1</span> متر
                </span>
              </div>
              {openParts.map((part) => (
                <span key={part.key} className="pin" data-part={part.key} data-s={part.key === sel.part ? "sel" : undefined} />
              ))}
              <div className="plabel" hidden={!selected}>
                <span>{selected ? selected.name : null}</span>
              </div>
            </div>
            {image && photo ? <Image className="dg-photo" src={image.src} alt={image.alt} fill sizes="(min-width: 1024px) 60vw, 100vw" /> : null}
          </div>
          <div className="dg-tools">
            <p className="dg-hint" aria-live="polite">
              {open ? HINT.zone : HINT.idle}
            </p>
            {/* تعطيل الزرّين وظهور «الرسم كامل» يكتبها محرّك الرسم مع الكاميرا، وهو من يسمع ضغطاتها. القيم هنا حال الرسم كاملاً، وثابتة فلا يعيد React كتابتها */}
            <div className="zoom" role="group" aria-label="تكبير الرسم">
              <button ref={resetRef} type="button" className="zreset" hidden>
                الرسم كامل
              </button>
              <button ref={zoomOutRef} type="button" className="zbtn" aria-label="صغّر الرسم" disabled>
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M6 12h12" />
                </svg>
              </button>
              <button ref={zoomInRef} type="button" className="zbtn" aria-label="كبّر الرسم">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M6 12h12M12 6v12" />
                </svg>
              </button>
            </div>
          </div>
        </div>
        <div className="dg-side">
          <div className="zone-tabs" id={ZONES_ID} role="group" aria-label="نقاط المخطط" hidden={hydrated && !!open}>
            {zones.map(({ zone, parts: zoneParts }) =>
              hydrated ? (
                <button
                  key={zone.id}
                  type="button"
                  className="zone-tab"
                  data-zone={zone.id}
                  aria-pressed={zone.id === sel.zone}
                  hidden={sel.layer !== "all" && zone.layer !== sel.layer}
                  disabled={zoneParts.length === 0}
                  onClick={() => openZone(zone.id)}
                >
                  <ZoneTabBody zone={zone} count={zoneParts.length} />
                </button>
              ) : zoneParts.length ? (
                <a key={zone.id} className="zone-tab" data-zone={zone.id} href={"#" + zoneAnchor(zone.id)}>
                  <ZoneTabBody zone={zone} count={zoneParts.length} />
                </a>
              ) : (
                <span key={zone.id} className="zone-tab" data-zone={zone.id}>
                  <ZoneTabBody zone={zone} count={0} />
                </span>
              ),
            )}
          </div>
          {hydrated ? (
            <div className="dg-parts" hidden={!open}>
              {open ? (
                <>
                  <div className="parts-head">
                    <button type="button" className="back" onClick={(e) => closeZone(e.detail === 0)}>
                      {BACK_ICON}
                      كل النقاط
                    </button>
                    <h3 ref={headingRef} tabIndex={-1}>
                      {open.zone.name}
                    </h3>
                  </div>
                  <ul key={open.zone.id} ref={trayRef} className="tray" onScroll={onTrayScroll}>
                    {openParts.map((part) => {
                      const on = part.key === sel.part;
                      return (
                        <li key={part.key} className="pcard" data-part={part.key} data-s={on ? "sel" : undefined}>
                          <button type="button" className="psel" aria-pressed={on} onClick={() => selectPart(part.key)}>
                            <span className="tile-ic">
                              <PartShape glyph={part.key} system={open.zone.layer} size={52} />
                            </span>
                            <span className="pname">{part.name}</span>
                          </button>
                          <Link className="pgo" href={partHrefBase + part.key} aria-label={"افتح صفحة القطعة: " + part.name}>
                            افتح صفحة القطعة
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : null}
            </div>
          ) : (
            <StaticZones zones={zones} partHrefBase={partHrefBase} />
          )}
        </div>
      </div>
    </section>
  );
}
