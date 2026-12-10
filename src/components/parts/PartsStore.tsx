"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { VehicleField, useVehicleChoice } from "@/components/requests/VehicleField";
import type { PartsCatalog as PartsCatalogData } from "@/lib/data/parts";
import type { VehicleImageRow } from "@/lib/data/vehicles";
import { looksLikeZoneHash } from "@/lib/diagram/zone-hash";
import { returnedJustNow } from "@/lib/history-return";
import { useHydrated } from "@/lib/local-store";
import type { VehicleCatalog } from "@/lib/vehicle-choice";
import { CommonRow, StaticPanels, SystemPanel, SystemTiles, arriveAtSection, partHref, revealSection } from "./PartsCatalog";
import { PartsDiagram } from "./PartsDiagram";
import { PartsSearch } from "./PartsSearch";

/** رابط قسم نظام في نسخة الخادم (‎#sys-electrical‎): بلاطة ضُغطت قبل اكتمال الترطيب */
const SYSTEM_HASH = /^#sys-([a-z0-9_-]+)$/;

/**
 * قارئ استعلام الرابط. useSearchParams يُخرج ما حوله من نسخة الخادم الثابتة، فيُعزل هنا وحده تحت
 * Suspense بلا بديل: المتجر كله يُرسم من الخادم بالحالة الافتراضية (بلا استعلام)، وهذا يبلّغه
 * بالاستعلام في المتصفح قبل الرسم، ثم مع كل انتقال داخل الصفحة.
 */
function UrlQuery({ onRead }: { onRead: (query: string) => void }) {
  const query = useSearchParams().toString();
  useLayoutEffect(() => {
    onRead(query);
  }, [query, onRead]);
  return null;
}

/**
 * متجر القطع (/parts) بخطواته (برومت v2.0، القسم 5): سيارتك شريحة أعلى الصفحة من كراجي وتغييرها
 * يفتح منتقي السيارة الموحد، ثم القطعة: بحث واحد، ثم مخطط السيارة بهيكل سيارة العميل، ثم الأنظمة
 * الأربعة (كل نظام يفتح فئاته ثم قطعه) وصف «القطع الشائعة» — ترتيب برومت v2.1، القسم 7. كل قطعة
 * تفتح صفحتها (/parts/[part]) وفيها الخطوة الثالثة. النظام المفتوح في الرابط (‎?system=‎، ومعه
 * ‎&cat=‎ لفئة يفتحها البحث باسم القسم)، ونقطة المخطط المفتوحة في جزئه بعد # (يكتبه المخطط نفسه).
 *
 * المتجر يُرسم من الخادم بأقسامه الخمسة في ترتيبها ومقاساتها، فأول رسم هو شكل الصفحة بعد الترطيب
 * ولا يقفز شيء. ما يعتمد على الرابط (النظام المفتوح، ‎?vehicle=‎، ‎?q=‎، ‎?new=1‎) يدخل بعد قراءة
 * الرابط في المتصفح. وبلا JavaScript: المخطط بقوائم نقاطه، والبلاطات روابط لأقسام الأنظمة المفتوحة
 * كلها (StaticPanels)، وحقل السيارة والبحث لا يظهران.
 */
export function PartsStore({
  catalog,
  vehicleCatalog,
  vehicleImages,
  diagramShell,
}: {
  catalog: PartsCatalogData;
  vehicleCatalog: VehicleCatalog;
  vehicleImages: readonly VehicleImageRow[];
  /** نسخة الخادم من مخطط السيارة بالهيكل الافتراضي */
  diagramShell: ReactNode;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  // استعلام الرابط الحالي، وأول استعلام قُرئ (null قبل القراءة): به تبدأ خانة البحث وحقل السيارة
  const [url, setUrl] = useState<{ query: string; first: string | null }>({ query: "", first: null });
  const onRead = useCallback((query: string) => setUrl((was) => (was.first !== null && was.query === query ? was : { query, first: was.first ?? query })), []);
  const params = useMemo(() => new URLSearchParams(url.query), [url.query]);
  const first = useMemo(() => new URLSearchParams(url.first ?? ""), [url.first]);
  const startFresh = first.get("new") === "1";
  const startQuery = first.get("q") ?? "";

  const choice = useVehicleChoice(vehicleCatalog, { preferredId: params.get("vehicle") ?? undefined, fresh: params.get("new") === "1" });
  const { chosen } = choice;

  // الروابط الأقدم ‎?part=‎ تفتح صفحة القطعة
  const legacyPart = params.get("part");
  const legacyKnown = legacyPart !== null && catalog.types.some((t) => t.key === legacyPart);
  useEffect(() => {
    if (legacyPart && legacyKnown) router.replace(partHref(legacyPart));
  }, [legacyPart, legacyKnown, router]);

  const system = catalog.systems.find((s) => s.key === params.get("system")) ?? null;
  const category = system ? (catalog.categories.find((c) => c.system === system.key && c.key === params.get("cat")) ?? null) : null;

  // بعد فتح نظام يظهر قسمه وينتقل التركيز لعنوانه، أو لفئته إن سمّاها الرابط. وعند الوصول للصفحة
  // والنظام في رابطها ينزل قسمه لأعلى الشاشة بلا تركيز (الأنظمة تحت المخطط)، إلا لمن رجع في السجل
  // أو مرّر الصفحة فموضعه يبقى، ولمن رابطه يفتح نقطة في المخطط.
  const arrived = useRef(false);
  const read = url.first !== null;
  const systemKey = system?.key ?? null;
  const categoryKey = category?.key ?? null;
  const systemKeys = useMemo(() => catalog.systems.map((s) => s.key as string), [catalog.systems]);
  useEffect(() => {
    if (!read) return;
    if (arrived.current) {
      if (systemKey) revealSection(systemKey, categoryKey);
      return;
    }
    arrived.current = true;
    if (systemKey) {
      if (!returnedJustNow() && !looksLikeZoneHash(window.location.hash)) arriveAtSection(systemKey, categoryKey);
      return;
    }
    // بلاطة نظام ضُغطت قبل الترطيب (رابطها ‎#sys-…‎ لقسم نسخة الخادم): تُفتح الآن
    const pressed = SYSTEM_HASH.exec(window.location.hash)?.[1];
    if (pressed && systemKeys.includes(pressed)) router.replace(`/parts?system=${pressed}`, { scroll: false });
  }, [read, systemKey, categoryKey, systemKeys, router]);

  const listed = chosen?.vehicle_slug ? vehicleCatalog.vehicles.some((v) => v.slug === chosen.vehicle_slug && v.enabled) : false;

  return (
    <>
      <Suspense fallback={null}>
        <UrlQuery onRead={onRead} />
      </Suspense>

      <section className="parts-sec parts-vehicle" aria-label="سيارتك">
        <VehicleField
          // ‎?new=1‎ يفتح المنتقي من بدايته: الحقل يبدأ من جديد حين يُقرأ من الرابط
          key={startFresh ? "new" : "kept"}
          catalog={vehicleCatalog}
          choice={choice}
          legend="سيارتك"
          startOpen={startFresh}
          chipHint={listed ? "التوافق مع سيارتك يتأكد في رسالة التأكيد" : "اطلب ونأكد لك التوفر خلال 12 ساعة"}
          notListedNote="اطلب ونأكد لك التوفر خلال 12 ساعة"
        />
      </section>

      <PartsSearch
        // ‎?q=‎ يملأ خانة البحث عند بدايتها: تبدأ من جديد حين يُقرأ من الرابط
        key={"q:" + startQuery}
        systems={catalog.systems}
        categories={catalog.categories}
        types={catalog.types}
        outOfScopeTerms={catalog.outOfScopeTerms}
        searchAliases={catalog.searchAliases}
        vehicleLabel={chosen?.vehicle_label ?? null}
        initialQuery={startQuery}
        openSystem={systemKey}
        openCategory={categoryKey}
      />

      <PartsDiagram types={catalog.types} vehicleCatalog={vehicleCatalog} vehicleImages={vehicleImages} chosen={chosen} shell={diagramShell} />

      <section className="parts-sec" aria-labelledby="systems-title">
        <h2 id="systems-title" className="sec-title">
          اختر النظام
        </h2>
        <SystemTiles systems={catalog.systems} selected={system?.key ?? null} anchors={!hydrated} />
        {system && (
          <SystemPanel key={system.key} system={system} categories={catalog.categories} types={catalog.types} openCategory={categoryKey} />
        )}
      </section>

      <CommonRow types={catalog.types} />

      {hydrated ? null : <StaticPanels systems={catalog.systems} categories={catalog.categories} types={catalog.types} />}
    </>
  );
}
