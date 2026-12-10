"use client";

import { useMemo, type ReactNode } from "react";
import { LazyDiagram } from "@/components/diagram/LazyDiagram";
import type { PartTypeRow } from "@/lib/data/parts";
import { bodyName, imageOfGeneration, type VehicleImageRow } from "@/lib/data/vehicles";
import { placedParts } from "@/lib/diagram/zone-parts";
import { DEFAULT_BODY, bodyOfChosen, type ChosenVehicle, type VehicleCatalog } from "@/lib/vehicle-choice";

/**
 * مخطط السيارة في صفحة القطع (برومت v2.0، القسم 5): طريق ثانٍ لنفس قطع الكتالوج. الرسم بهيكل سيارة
 * العميل (من جيلها ثم موديلها)، وبلا سيارة مختارة يظهر الهيكل الافتراضي باسمه. القطع من الكتالوج
 * المنشور فقط، وتبديل «صورة / مخطط» يظهر حين توجد صورة لجيل السيارة في vehicle_images.
 *
 * shell نسخة الخادم بالهيكل الافتراضي (DiagramShell، ترسمها الصفحة)، وهيكل سيارة العميل يدخل مع
 * المخطط التفاعلي حين يُحمَّل منطقه (LazyDiagram).
 */
export function PartsDiagram({
  types,
  vehicleCatalog,
  vehicleImages,
  chosen,
  shell,
}: {
  types: readonly PartTypeRow[];
  vehicleCatalog: VehicleCatalog;
  vehicleImages: readonly VehicleImageRow[];
  /** سيارة العميل، أو null قبل الاختيار */
  chosen: ChosenVehicle | null;
  shell: ReactNode;
}) {
  const parts = useMemo(() => placedParts(types), [types]);
  const body = bodyOfChosen(chosen, vehicleCatalog);
  const photo = imageOfGeneration(vehicleImages, chosen?.generation_id);
  return (
    <div className="parts-sec parts-dg">
      <LazyDiagram
        shell={shell}
        shellBody={DEFAULT_BODY}
        body={body}
        bodyLabel={bodyName(body)}
        carLabel={chosen?.vehicle_label ?? null}
        parts={parts}
        image={photo ? { src: photo.image_url, alt: photo.alt } : null}
      />
    </div>
  );
}
