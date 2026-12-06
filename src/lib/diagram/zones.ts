/**
 * طبقات مخطط السيارة الخمس ونقاطه العشر (برومت v2.0، القسم 5). القيم من النموذج المرجعي
 * docs/design/v2/vehicle-diagram.html، واختبار diagram.test.ts يطابقها معه.
 *
 * الطبقة نظام من جدول part_systems، والنقطة تسرد مفاتيح قطعها من جدول part_types بترتيب عرضها.
 */
import { PART_SYSTEMS, type PartSystemKey } from "@/data/part-systems";
import type { DiagramZoneId } from "@/data/part-types";

export type DiagramLayerId = "all" | PartSystemKey;

export interface DiagramLayer {
  id: DiagramLayerId;
  name: string;
}

/** «الكل» ثم الأنظمة الأربعة بترتيبها وأسمائها في الجدول */
export const DIAGRAM_LAYERS: readonly DiagramLayer[] = [
  { id: "all", name: "الكل" },
  ...[...PART_SYSTEMS].sort((a, b) => a.sort - b.sort).map((system): DiagramLayer => ({ id: system.key, name: system.name })),
];

export interface DiagramZone {
  id: DiagramZoneId;
  /** الرقم المكتوب في البالون */
  n: number;
  layer: PartSystemKey;
  /** صف بالونها: فوق السيارة أو تحتها */
  row: "top" | "bottom";
  name: string;
  /** مفاتيح قطعها بترتيب عرضها */
  parts: readonly string[];
  /** قطع موضعها بعيد عن بقية النقطة: لا تدخل في إطار التكبير، والكاميرا تنتقل لها عند اختيارها */
  remote?: readonly string[];
}

export const DIAGRAM_ZONES: readonly DiagramZone[] = [
  { id: "z1", n: 1, layer: "electrical", row: "top", name: "الكهرباء والبطارية", parts: ["battery", "alternator", "starter", "coil", "spark_plugs", "fuses_relays"] },
  { id: "z2", n: 2, layer: "electrical", row: "top", name: "الأنوار الأمامية", parts: ["headlamp", "fog_lamp", "bulbs"] },
  { id: "z3", n: 3, layer: "electrical", row: "top", name: "الأنوار الخلفية", parts: ["tail_lamp", "bulbs"] },
  { id: "z4", n: 4, layer: "ac", row: "top", name: "المقصورة والتكييف", parts: ["ac_compressor", "ac_condenser", "ac_evaporator", "ac_blower", "ac_valve", "cabin_filter"] },
  { id: "z5", n: 5, layer: "mechanics", row: "top", name: "التبريد والسيور", parts: ["radiator", "radiator_fan", "coolant_tank", "water_pump", "drive_belt", "belt_tensioner"] },
  { id: "z6", n: 6, layer: "mechanics", row: "bottom", name: "كراسي المكينة والقير", parts: ["engine_mount", "trans_mount"] },
  { id: "z7", n: 7, layer: "chassis", row: "bottom", name: "عضلات السيارة والدركسون الأمامية", parts: ["front_shocks", "strut_mount", "front_arm", "ball_joint", "stab_link", "steering_rack", "inner_tie_rod"] },
  { id: "z8", n: 8, layer: "chassis", row: "top", name: "عضلات السيارة الخلفية", parts: ["rear_shocks", "rear_arm", "wheel_bearing"] },
  { id: "z9", n: 9, layer: "mechanics", row: "bottom", name: "الفرامل", parts: ["rear_pads", "brake_disc", "front_pads", "brake_misc"], remote: ["front_pads", "brake_misc"] },
  { id: "z10", n: 10, layer: "mechanics", row: "bottom", name: "الوقود والعادم", parts: ["fuel_pump", "fuel_filter", "catalytic", "exhaust"] },
];

const ZONE_BY_ID: ReadonlyMap<string, DiagramZone> = new Map(DIAGRAM_ZONES.map((zone) => [zone.id, zone]));

/** النقطة برقمها. الرقم من نوع DiagramZoneId له نقطة دائماً، والنص الحر (من رابط مثلاً) قد لا يكون له */
export function zoneById(id: DiagramZoneId): DiagramZone;
export function zoneById(id: string): DiagramZone | undefined;
export function zoneById(id: string): DiagramZone | undefined {
  return ZONE_BY_ID.get(id);
}

/** نقاط طبقة بترتيبها، و«الكل» يرجع العشر */
export function zonesOfLayer(layer: DiagramLayerId): readonly DiagramZone[] {
  return layer === "all" ? DIAGRAM_ZONES : DIAGRAM_ZONES.filter((zone) => zone.layer === layer);
}
