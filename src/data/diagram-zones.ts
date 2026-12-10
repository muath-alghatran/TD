/**
 * جدول diagram_zones — نقاط مخطط السيارة العشر (برومت v2.0، القسم 5): الكهرباء والبطارية،
 * الأنوار الأمامية، الأنوار الخلفية، المقصورة والتكييف، التبريد والسيور، كراسي المكينة والقير،
 * عضلات السيارة والدركسون الأمامية، عضلات السيارة الخلفية، الفرامل، الوقود والعادم. لا نقاط للبدي.
 *
 * layer هو النظام (مفتاح في part_systems) الذي تضيء معه النقطة، وparts قطعها بترتيب عرضها —
 * مفاتيح من part_types. القطعة تظهر في نقطتها الأساسية (العمود zone_id) وقد تتكرر في غيرها:
 * اللمبات في الأنوار الأمامية والخلفية. هندسة الرسم (صف البالون والقطع البعيدة) تُضاف في
 * src/lib/diagram/zones.ts، ومواقع النقاط والقطع على كل هيكل في src/lib/diagram/bodies/.
 *
 * booking_service خدمة الحجز (slug في services) التي يفتحها زر «احجز فحص لهذي المنطقة» في لوحة
 * النقطة (برومت v2.1، القسم 7): نقاط الكهرباء لفحص الكهرباء، والتكييف لكهرباء المكيف، وعضلات
 * السيارة لفحصها. null = بلا زر: نقاط الميكانيكا العامة قطعها تُباع وتُركَّب وفحصها ليس من خدمات
 * الحجز العشر، حتى يقرر المالك.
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
  /** خدمة الحجز التي يفتحها زر فحص المنطقة، أو null للنقطة التي بلا زر */
  booking_service: string | null;
}

export const DIAGRAM_ZONE_ROWS: readonly DiagramZoneRow[] = [
  { id: "z1", n: 1, layer: "electrical", name: "الكهرباء والبطارية", parts: ["battery", "alternator", "starter", "coil", "spark_plugs", "fuses_relays"], booking_service: "electrical-check" },
  { id: "z2", n: 2, layer: "electrical", name: "الأنوار الأمامية", parts: ["headlamp", "fog_lamp", "bulbs"], booking_service: "electrical-check" },
  { id: "z3", n: 3, layer: "electrical", name: "الأنوار الخلفية", parts: ["tail_lamp", "bulbs"], booking_service: "electrical-check" },
  { id: "z4", n: 4, layer: "ac", name: "المقصورة والتكييف", parts: ["ac_compressor", "ac_condenser", "ac_evaporator", "ac_blower", "ac_valve", "cabin_filter"], booking_service: "ac-electrical" },
  { id: "z5", n: 5, layer: "mechanics", name: "التبريد والسيور", parts: ["radiator", "radiator_fan", "coolant_tank", "water_pump", "drive_belt", "belt_tensioner"], booking_service: null },
  { id: "z6", n: 6, layer: "mechanics", name: "كراسي المكينة والقير", parts: ["engine_mount", "trans_mount"], booking_service: null },
  {
    id: "z7",
    n: 7,
    layer: "chassis",
    name: "عضلات السيارة والدركسون الأمامية",
    parts: ["front_shocks", "strut_mount", "front_arm", "ball_joint", "stab_link", "steering_rack", "inner_tie_rod"],
    booking_service: "suspension-check",
  },
  { id: "z8", n: 8, layer: "chassis", name: "عضلات السيارة الخلفية", parts: ["rear_shocks", "rear_arm", "wheel_bearing"], booking_service: "suspension-check" },
  { id: "z9", n: 9, layer: "mechanics", name: "الفرامل", parts: ["rear_pads", "brake_disc", "front_pads", "brake_misc"], booking_service: null },
  { id: "z10", n: 10, layer: "mechanics", name: "الوقود والعادم", parts: ["fuel_pump", "fuel_filter", "catalytic", "exhaust"], booking_service: null },
];
