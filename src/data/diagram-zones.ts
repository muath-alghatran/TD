/**
 * جدول diagram_zones — نقاط مخطط السيارة العشر (برومت v2.0، القسم 5): الكهرباء والبطارية،
 * الأنوار الأمامية، الأنوار الخلفية، المقصورة والتكييف، التبريد والسيور، كراسي المكينة والقير،
 * عضلات السيارة والدركسون الأمامية، عضلات السيارة الخلفية، الفرامل، الوقود والعادم. لا نقاط للبدي.
 *
 * layer هو النظام (مفتاح في part_systems) الذي تضيء معه النقطة، وparts قطعها بترتيب عرضها —
 * مفاتيح من part_types. القطعة تظهر في نقطتها الأساسية (العمود zone_id) وقد تتكرر في غيرها:
 * اللمبات في الأنوار الأمامية والخلفية. هندسة الرسم (صف البالون والقطع البعيدة) تُضاف في
 * src/lib/diagram/zones.ts، ومواقع النقاط والقطع على كل هيكل في src/lib/diagram/bodies/.
 */
import type { PartSystemKey } from "./part-systems";
import type { DiagramZoneId } from "./part-types";

export interface DiagramZoneRow {
  id: DiagramZoneId;
  /** رقمها في الرسم وترتيبها */
  n: number;
  layer: PartSystemKey;
  name: string;
  parts: readonly string[];
}

export const DIAGRAM_ZONE_ROWS: readonly DiagramZoneRow[] = [
  { id: "z1", n: 1, layer: "electrical", name: "الكهرباء والبطارية", parts: ["battery", "alternator", "starter", "coil", "spark_plugs", "fuses_relays"] },
  { id: "z2", n: 2, layer: "electrical", name: "الأنوار الأمامية", parts: ["headlamp", "fog_lamp", "bulbs"] },
  { id: "z3", n: 3, layer: "electrical", name: "الأنوار الخلفية", parts: ["tail_lamp", "bulbs"] },
  { id: "z4", n: 4, layer: "ac", name: "المقصورة والتكييف", parts: ["ac_compressor", "ac_condenser", "ac_evaporator", "ac_blower", "ac_valve", "cabin_filter"] },
  { id: "z5", n: 5, layer: "mechanics", name: "التبريد والسيور", parts: ["radiator", "radiator_fan", "coolant_tank", "water_pump", "drive_belt", "belt_tensioner"] },
  { id: "z6", n: 6, layer: "mechanics", name: "كراسي المكينة والقير", parts: ["engine_mount", "trans_mount"] },
  {
    id: "z7",
    n: 7,
    layer: "chassis",
    name: "عضلات السيارة والدركسون الأمامية",
    parts: ["front_shocks", "strut_mount", "front_arm", "ball_joint", "stab_link", "steering_rack", "inner_tie_rod"],
  },
  { id: "z8", n: 8, layer: "chassis", name: "عضلات السيارة الخلفية", parts: ["rear_shocks", "rear_arm", "wheel_bearing"] },
  { id: "z9", n: 9, layer: "mechanics", name: "الفرامل", parts: ["rear_pads", "brake_disc", "front_pads", "brake_misc"] },
  { id: "z10", n: 10, layer: "mechanics", name: "الوقود والعادم", parts: ["fuel_pump", "fuel_filter", "catalytic", "exhaust"] },
];
