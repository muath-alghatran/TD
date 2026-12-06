"use client";

import { useMemo } from "react";
import { VehicleDiagram, type DiagramPart } from "@/components/diagram/VehicleDiagram";
import type { PartTypeRow } from "@/lib/data/parts";
import { bodyName, imageOfGeneration, type VehicleImageRow } from "@/lib/data/vehicles";
import { bodyOfChosen, type ChosenVehicle, type VehicleCatalog } from "@/lib/vehicle-choice";

/**
 * مخطط السيارة في صفحة القطع (برومت v2.0، القسم 5): طريق ثانٍ لنفس قطع الكتالوج. الرسم بهيكل سيارة
 * العميل (من جيلها ثم موديلها)، وبلا سيارة مختارة يظهر الهيكل الافتراضي باسمه. القطع من الكتالوج
 * المنشور فقط، وتبديل «صورة / مخطط» يظهر حين توجد صورة لجيل السيارة في vehicle_images.
 */
export function PartsDiagram({
  types,
  vehicleCatalog,
  vehicleImages,
  chosen = null,
}: {
  types: readonly PartTypeRow[];
  vehicleCatalog: VehicleCatalog;
  vehicleImages: readonly VehicleImageRow[];
  /** سيارة العميل، أو null قبل الاختيار وفي نسخة الخادم */
  chosen?: ChosenVehicle | null;
}) {
  const parts = useMemo<DiagramPart[]>(() => types.flatMap((t) => (t.zone_id ? [{ key: t.key, name: t.name, zone_id: t.zone_id }] : [])), [types]);
  const body = bodyOfChosen(chosen, vehicleCatalog);
  const photo = imageOfGeneration(vehicleImages, chosen?.generation_id);
  return (
    <div className="parts-sec parts-dg">
      <VehicleDiagram
        body={body}
        bodyLabel={bodyName(body)}
        carLabel={chosen?.vehicle_label ?? null}
        parts={parts}
        image={photo ? { src: photo.image_url, alt: photo.alt } : null}
      />
    </div>
  );
}
