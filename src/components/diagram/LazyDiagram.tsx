"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { BodyType } from "@/lib/data/vehicles";
import { ZONE_ANCHOR_PREFIX, looksLikeZoneHash } from "@/lib/diagram/zone-hash";
// يسجّل مستمع الرجوع في السجل من أول تحميل للصفحة، قبل أن يُحمَّل منطق المخطط
import "@/lib/history-return";
import type { VehicleDiagram, VehicleDiagramProps } from "./VehicleDiagram";
import "./diagram.css";

type Diagram = typeof VehicleDiagram;

/** المخطط يُحمَّل حين يصير على هذا البعد من الشاشة أو أقرب */
const NEAR_MARGIN = "600px 0px";

/*
 * منطق المخطط (VehicleDiagram ورسوماته العشرة ومحرّك الكاميرا) ملف مستقل يُطلب مرة واحدة في الجلسة.
 * بعد أول تحميل يبقى هنا، فمن رجع للصفحة يجد المخطط التفاعلي من أول رسم.
 */
let ready: Diagram | null = null;
let request: Promise<Diagram> | null = null;
function loadDiagram(): Promise<Diagram> {
  request ??= import("./VehicleDiagram").then(
    (mod) => (ready = mod.VehicleDiagram),
    (error: unknown) => {
      // فشل التحميل (انقطاع مثلاً): الطلب القادم يحاول من جديد
      request = null;
      throw error;
    },
  );
  return request;
}

/** عنصر تحكم في نسخة الخادم ونظيره في المخطط التفاعلي: محدد يجده في الاثنين، ورابط نقطته إن كان زر نقطة */
interface Control {
  selector: string;
  hash: string | null;
}

function controlOf(target: EventTarget | null): Control | null {
  if (!(target instanceof Element)) return null;
  const zone = target.closest<HTMLElement>(".zone-tab[data-zone], .bal[data-zone]");
  if (zone?.dataset.zone) {
    const kind = zone.classList.contains("bal") ? ".bal" : ".zone-tab";
    return { selector: `${kind}[data-zone="${zone.dataset.zone}"]`, hash: "#" + ZONE_ANCHOR_PREFIX + zone.dataset.zone };
  }
  const layer = target.closest<HTMLElement>(".chip[data-layer]");
  if (layer?.dataset.layer) return { selector: `.chip[data-layer="${layer.dataset.layer}"]`, hash: null };
  // زر التصغير معطّل والرسم كامل، فالمضغوط زر التكبير
  if (target.closest(".zbtn:not(:disabled)")) return { selector: ".zoom .zbtn:not(:disabled)", hash: null };
  return null;
}

export interface LazyDiagramProps extends Omit<VehicleDiagramProps, "calmFirst"> {
  /** نسخة الخادم (DiagramShell) كما رسمها الخادم */
  shell: ReactNode;
  /** الهيكل المرسوم في نسخة الخادم */
  shellBody: BodyType;
}

/**
 * مخطط السيارة بتحميل مؤجل (برومت v2.1، القسم 7): الرسم يصل من الخادم كاملاً بأبعاده (shell)، ومنطقه
 * التفاعلي يُحمَّل حين يقترب المخطط من الشاشة، أو فوراً إذا كان الرابط يفتح نقطة (‎#dg-z7‎)، أو عند أول
 * لمسة أو مفتاح على النسخة الثابتة. فلا يدخل JavaScript المخطط في أول شاشة.
 *
 * التبديل خطوة واحدة وبلا Suspense: المكوّن التفاعلي يُركَّب مكان النسخة الثابتة بهيكل سيارة العميل كما
 * هو تلك اللحظة، في الصندوق نفسه. والضغطة التي سبقت التحميل لا تضيع: تُعاد على نظير العنصر بعد
 * التركيب (زر نقطة، بالون، طبقة، تكبير)، والتركيز يرجع لنظير ما كان عليه. والرابط الذي يفتح نقطة لا
 * يفتح قائمة نسخة الخادم والمنطق في الطريق (CSS يقرأ data-diagram): المخطط التفاعلي يفتحها حين يصل،
 * فلا يتبدل ارتفاع البلوك مرتين. وإن تعذّر التحميل (data-diagram="failed") ترجع قوائم نسخة الخادم،
 * وزر النقطة يكمل برابطه إلى قائمة قطعها.
 */
export function LazyDiagram({ shell, shellBody, ...props }: LazyDiagramProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState<{ Diagram: Diagram; fromShell: boolean } | null>(() => (ready ? { Diagram: ready, fromShell: false } : null));
  const [failed, setFailed] = useState(false);
  const replay = useRef<Control | null>(null);
  const refocus = useRef<string | null>(null);
  const waiting = live === null;

  useEffect(() => {
    const host = hostRef.current;
    if (!waiting || !host) return;
    let mounted = true;
    let asked = false;
    const start = (): void => {
      if (asked) return;
      asked = true;
      loadDiagram().then(
        (Diagram) => {
          if (!mounted) return;
          const focused = document.activeElement;
          refocus.current = focused && host.contains(focused) ? (controlOf(focused)?.selector ?? null) : null;
          setLive({ Diagram, fromShell: true });
        },
        () => {
          asked = false;
          // بلا منطق المخطط: قوائم نسخة الخادم ترجع تعمل (data-diagram="failed")، وضغطة زر النقطة
          // تكمل برابطها فتظهر قائمة قطعها
          const hash = replay.current?.hash;
          replay.current = null;
          if (!mounted) return;
          setFailed(true);
          if (hash) window.location.hash = hash;
        },
      );
    };

    const onHash = (): void => {
      if (looksLikeZoneHash(window.location.hash)) start();
    };
    const onClick = (event: MouseEvent): void => {
      const control = controlOf(event.target);
      if (control && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        replay.current = control;
        // رابط النقطة لا يتبعه المتصفح الآن: الضغطة تُعاد على زرها بعد التركيب فتُفتح بحركتها
        event.preventDefault();
      }
      start();
    };
    window.addEventListener("hashchange", onHash);
    host.addEventListener("pointerdown", start, { passive: true });
    host.addEventListener("keydown", start);
    host.addEventListener("focusin", start);
    host.addEventListener("click", onClick, true);

    // الحاوية بلا صندوق (display: contents)، فالمراقَب جذر النسخة الثابتة نفسه
    const box = host.firstElementChild;
    let observer: IntersectionObserver | null = null;
    if (looksLikeZoneHash(window.location.hash) || !box || typeof IntersectionObserver === "undefined") start();
    else {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) start();
        },
        { rootMargin: NEAR_MARGIN },
      );
      observer.observe(box);
    }
    return () => {
      mounted = false;
      observer?.disconnect();
      window.removeEventListener("hashchange", onHash);
      host.removeEventListener("pointerdown", start);
      host.removeEventListener("keydown", start);
      host.removeEventListener("focusin", start);
      host.removeEventListener("click", onClick, true);
    };
  }, [waiting]);

  // بعد التبديل: التركيز لنظير العنصر الذي كان عليه، قبل الرسم
  useLayoutEffect(() => {
    if (waiting) return;
    const selector = refocus.current;
    refocus.current = null;
    if (selector) hostRef.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  }, [waiting]);

  // ثم الضغطة التي سبقت التحميل تُعاد على نظير عنصرها، ومحرّك الرسم جاهز
  useEffect(() => {
    if (waiting) return;
    const control = replay.current;
    replay.current = null;
    if (control) hostRef.current?.querySelector<HTMLElement>(control.selector)?.click();
  }, [waiting]);

  return (
    <div ref={hostRef} className="dg-lazy" data-diagram={live ? "live" : failed ? "failed" : "static"}>
      {live ? <live.Diagram {...props} calmFirst={live.fromShell && props.body === shellBody} /> : shell}
    </div>
  );
}
