"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { VehicleField, useVehicleChoice } from "@/components/requests/VehicleField";
import { VehicleDiagramLevel1 } from "@/components/vehicle/VehicleDiagramLevel1";
import { VehicleDiagramLevel2 } from "@/components/vehicle/VehicleDiagramLevel2";
import type { PartCategoryRow, PartsCatalog as PartsCatalogData, PartTypeRow } from "@/lib/data/parts";
import { ELECTRICAL_ZONES, catalogGroupsInZone } from "@/lib/diagram-zones";
import { typesWord } from "@/lib/format";
import type { VehicleCatalog } from "@/lib/vehicle-choice";
import { CommonRow, SystemPanel, SystemTiles, partHref } from "./PartsCatalog";
import { PartsSearch } from "./PartsSearch";

/**
 * متجر القطع (/parts) بخطواته (برومت v2.0، القسم 5): سيارتك شريحة أعلى الصفحة من كراجي وتغييرها
 * يفتح منتقي السيارة الموحد، ثم القطعة: بحث واحد، وتحته الأنظمة الأربعة (كل نظام يفتح فئاته ثم
 * قطعه)، وصف «القطع الشائعة»، ومخطط السيارة طريقاً ثانياً لنفس القطع. كل قطعة تفتح صفحتها
 * (/parts/[part]) وفيها الخطوة الثالثة. النظام المفتوح ونقطة المخطط في الرابط (‎?system=‎ و‎?zone=‎).
 */
export function PartsStore({ catalog, vehicleCatalog }: { catalog: PartsCatalogData; vehicleCatalog: VehicleCatalog }) {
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
  const zone = ELECTRICAL_ZONES.find((z) => z.id === params.get("zone")) ?? null;

  // بعد فتح نظام يظهر قسمه وينتقل التركيز لعنوانه (لا عند أول تحميل)
  const mounted = useRef(false);
  const systemKey = system?.key ?? null;
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (!systemKey) return;
    const title = document.getElementById(`sys-${systemKey}-title`);
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: "nearest" });
  }, [systemKey]);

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

      <PartsSearch types={catalog.types} outOfScopeTerms={catalog.outOfScopeTerms} vehicleLabel={chosen?.vehicle_label ?? null} initialQuery={params.get("q") ?? ""} />

      <section className="parts-sec" aria-labelledby="systems-title">
        <h2 id="systems-title" className="sec-title">
          اختر النظام
        </h2>
        <SystemTiles systems={catalog.systems} selected={system?.key ?? null} />
        {system && <SystemPanel key={system.key} system={system} categories={catalog.categories} types={catalog.types} />}
      </section>

      <CommonRow types={catalog.types} />

      <PartsDiagram
        categories={catalog.categories}
        types={catalog.types}
        zoneId={zone?.id ?? null}
        onSelectZone={(id) => {
          const next = new URLSearchParams(params.toString());
          next.set("zone", id);
          router.replace(`/parts?${next.toString()}`, { scroll: false });
        }}
      />
    </>
  );
}

/**
 * مخطط السيارة: الضغط على نقطة يفتح قطعها تحت الرسم. بعد الاختيار — وبعد الرجوع من صفحة
 * قطعة — تُمرَّر القائمة لتظهر.
 */
function PartsDiagram({
  categories,
  types,
  zoneId,
  onSelectZone,
}: {
  categories: PartCategoryRow[];
  types: PartTypeRow[];
  zoneId: string | null;
  onSelectZone: (zoneId: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const points = useMemo(
    () =>
      ELECTRICAL_ZONES.map((zone) => ({
        zone,
        groups: catalogGroupsInZone(zone.id, categories, types),
      })),
    [categories, types],
  );
  const selected = points.find((p) => p.zone.id === zoneId) ?? null;

  useEffect(() => {
    if (zoneId) listRef.current?.scrollIntoView({ block: "nearest" });
  }, [zoneId]);

  return (
    <section className="parts-diagram" aria-labelledby="diagram-title">
      <h2 id="diagram-title" className="sec-title">
        مخطط السيارة
      </h2>
      <p className="hint" style={{ marginTop: 6 }}>
        اضغط على نقطة في السيارة وتطلع لك قطعها.
      </p>
      <VehicleDiagramLevel1
        points={points.map((p) => ({ zone: p.zone, types: p.groups.reduce((n, g) => n + g.types.length, 0) }))}
        selectedZone={zoneId}
        onSelectZone={onSelectZone}
      />
      {/* قارئ الشاشة: يُعلَن اسم النقطة وعدد أنواعها حين تُختار (القائمة نفسها تحته) */}
      <p className="sr-only" role="status">
        {selected ? `${selected.zone.name}: ${typesWord(selected.groups.reduce((n, g) => n + g.types.length, 0))}` : ""}
      </p>
      <div ref={listRef} className="zone-parts-slot">
        {selected && <VehicleDiagramLevel2 key={selected.zone.id} zone={selected.zone} groups={selected.groups} />}
      </div>
    </section>
  );
}
