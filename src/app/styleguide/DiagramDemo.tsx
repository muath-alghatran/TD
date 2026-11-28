"use client";

import { useState } from "react";
import { VehicleDiagramLevel1 } from "@/components/vehicle/VehicleDiagramLevel1";
import { ELECTRICAL_ZONES } from "@/lib/diagram-zones";

/** مخطط السيارة في دليل التصميم: النقطتان بأعداد نموذجية، والاختيار محلي */
export function DiagramDemo({ counts }: { counts: Record<string, number> }) {
  const [zone, setZone] = useState<string | null>(ELECTRICAL_ZONES[0]?.id ?? null);
  return (
    <VehicleDiagramLevel1
      points={ELECTRICAL_ZONES.map((z) => ({ zone: z, types: counts[z.id] ?? 0 }))}
      selectedZone={zone}
      onSelectZone={setZone}
    />
  );
}
