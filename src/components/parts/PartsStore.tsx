"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { VehicleField, useVehicleChoice } from "@/components/requests/VehicleField";
import type { PartsCatalog as PartsCatalogData } from "@/lib/data/parts";
import type { VehicleImageRow } from "@/lib/data/vehicles";
import type { VehicleCatalog } from "@/lib/vehicle-choice";
import { CommonRow, SystemPanel, SystemTiles, partHref } from "./PartsCatalog";
import { PartsDiagram } from "./PartsDiagram";
import { PartsSearch } from "./PartsSearch";

/**
 * متجر القطع (/parts) بخطواته (برومت v2.0، القسم 5): سيارتك شريحة أعلى الصفحة من كراجي وتغييرها
 * يفتح منتقي السيارة الموحد، ثم القطعة: بحث واحد، وتحته الأنظمة الأربعة (كل نظام يفتح فئاته ثم
 * قطعه)، وصف «القطع الشائعة»، ومخطط السيارة بهيكل سيارة العميل طريقاً ثانياً لنفس القطع. كل قطعة
 * تفتح صفحتها (/parts/[part]) وفيها الخطوة الثالثة. النظام المفتوح في الرابط (‎?system=‎، ومعه
 * ‎&cat=‎ لفئة يفتحها البحث باسم القسم)، ونقطة المخطط المفتوحة في جزئه بعد # (يكتبه المخطط نفسه).
 */
export function PartsStore({
  catalog,
  vehicleCatalog,
  vehicleImages,
}: {
  catalog: PartsCatalogData;
  vehicleCatalog: VehicleCatalog;
  vehicleImages: readonly VehicleImageRow[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  const choice = useVehicleChoice(vehicleCatalog, { preferredId: params.get("vehicle") ?? undefined, fresh: params.get("new") === "1" });
  const { chosen, hydrated } = choice;

  // الروابط الأقدم ‎?part=‎ تفتح صفحة القطعة
  const legacyPart = params.get("part");
  const legacyKnown = legacyPart !== null && catalog.types.some((t) => t.key === legacyPart);
  useEffect(() => {
    if (legacyPart && legacyKnown) router.replace(partHref(legacyPart));
  }, [legacyPart, legacyKnown, router]);

  const system = catalog.systems.find((s) => s.key === params.get("system")) ?? null;
  const category = system ? (catalog.categories.find((c) => c.system === system.key && c.key === params.get("cat")) ?? null) : null;

  // بعد فتح نظام يظهر قسمه وينتقل التركيز لعنوانه، أو لفئته إن سمّاها الرابط (لا عند أول تحميل)
  const mounted = useRef(false);
  const systemKey = system?.key ?? null;
  const categoryKey = category?.key ?? null;
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (!systemKey) return;
    const summary = categoryKey ? document.querySelector<HTMLElement>(`#pcat-${categoryKey} > summary`) : null;
    if (summary) {
      // الفئة المسماة تصعد لأعلى الشاشة لتظهر قطعها تحت اسمها
      summary.focus({ preventScroll: true });
      summary.parentElement?.scrollIntoView({ block: "start" });
      return;
    }
    const title = document.getElementById(`sys-${systemKey}-title`);
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: "nearest" });
  }, [systemKey, categoryKey]);

  const listed = chosen?.vehicle_slug ? vehicleCatalog.vehicles.some((v) => v.slug === chosen.vehicle_slug && v.enabled) : false;

  return (
    <>
      <section className="parts-sec parts-vehicle" aria-label="سيارتك">
        {hydrated && (
          <VehicleField
            catalog={vehicleCatalog}
            choice={choice}
            legend="سيارتك"
            startOpen={params.get("new") === "1"}
            chipHint={listed ? "التوافق مع سيارتك يتأكد في رسالة التأكيد" : "اطلب ونأكد لك التوفر خلال 12 ساعة"}
            notListedNote="اطلب ونأكد لك التوفر خلال 12 ساعة"
          />
        )}
      </section>

      <PartsSearch
        systems={catalog.systems}
        categories={catalog.categories}
        types={catalog.types}
        outOfScopeTerms={catalog.outOfScopeTerms}
        vehicleLabel={chosen?.vehicle_label ?? null}
        initialQuery={params.get("q") ?? ""}
      />

      <section className="parts-sec" aria-labelledby="systems-title">
        <h2 id="systems-title" className="sec-title">
          اختر النظام
        </h2>
        <SystemTiles systems={catalog.systems} selected={system?.key ?? null} />
        {system && (
          <SystemPanel key={system.key} system={system} categories={catalog.categories} types={catalog.types} openCategory={categoryKey} />
        )}
      </section>

      <CommonRow types={catalog.types} />

      <PartsDiagram types={catalog.types} vehicleCatalog={vehicleCatalog} vehicleImages={vehicleImages} chosen={chosen} />
    </>
  );
}
