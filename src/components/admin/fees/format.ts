import type { ShipPolicy } from "@/lib/domain/shipping";

/** مسارات الشحن لنوع القطعة (part_types.ship_policy) بأسمائها للقائد */
export const SHIP_POLICY_LABEL: Readonly<Record<ShipPolicy, string>> = {
  ship: "يُشحن",
  ground_only: "بري فقط",
  freight: "نقل مدن",
  centre_only: "المركز فقط",
};

export const SHIP_POLICY_HINT: Readonly<Record<ShipPolicy, string>> = {
  ship: "طرد أو نقل مدن بحسب الوزن",
  ground_only: "خدمة برية (الدينمو والسلف مثلاً)، وأيامها داخل وعد التوصيل",
  freight: "نقل مدن دائماً ولو خفّ وزنه",
  centre_only: "لا يُشحن أبداً: استلام من المركز فقط",
};

export const SHIP_POLICIES: readonly ShipPolicy[] = ["ship", "ground_only", "freight", "centre_only"];

export const LANE_LABEL = { parcel: "الطرود", freight: "نقل المدن" } as const;

/** الكيلو للعرض بلا أصفار زائدة: 19.6، 20، 0.5 */
export function kgText(kg: number): string {
  return `${Number.isInteger(kg) ? kg : Number(kg.toFixed(2))} كجم`;
}

/** «70×40×35 سم · 5 كجم» أو «بلا كرتون» */
export function boxText(box: { l: number; w: number; h: number; weight_kg: number } | null): string {
  return box ? `${box.l}×${box.w}×${box.h} سم · ${kgText(box.weight_kg)}` : "بلا كرتون";
}
