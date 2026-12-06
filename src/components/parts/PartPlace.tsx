"use client";

import { Suspense, lazy, type ReactNode } from "react";
import { useVehicleChoice } from "@/components/requests/VehicleField";
import type { DiagramZoneId } from "@/data/part-types";
import { DEFAULT_BODY, bodyOfChosen, type VehicleCatalog } from "@/lib/vehicle-choice";

/** رسم غير الهيكل الافتراضي يُحمَّل عند الحاجة فقط، فلا تدخل الهياكل العشرة في حزمة صفحة القطعة */
const PartLocation = lazy(() => import("@/components/diagram/PartLocation").then((m) => ({ default: m.PartLocation })));

/**
 * رسم «مكانها في السيارة» في صفحة القطعة بهيكل سيارة العميل. نسخة الخادم (children) مرسومة بالهيكل
 * الافتراضي وتبقى كما هي حين لا سيارة مختارة أو سيارته بنفس الهيكل، وغير ذلك يحل رسم هيكله محلها.
 */
export function PartPlace({
  zoneId,
  partKey,
  catalog,
  children,
}: {
  zoneId: DiagramZoneId;
  /** null لقطعة بلا موضع مرسوم: الرسم يضيء منطقة النقطة كلها */
  partKey: string | null;
  catalog: VehicleCatalog;
  /** الرسم بالهيكل الافتراضي كما خرج من الخادم */
  children: ReactNode;
}) {
  const { chosen } = useVehicleChoice(catalog);
  const body = bodyOfChosen(chosen, catalog);
  if (body === DEFAULT_BODY) return <>{children}</>;
  return (
    <Suspense fallback={children}>
      <PartLocation body={body} zoneId={zoneId} partKey={partKey} />
    </Suspense>
  );
}
