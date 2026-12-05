/**
 * مناطق مخطط المركبة الثماني: هندسة النموذج المرجعي (docs/prototype-parts.html) منفصلة عن بيانات
 * كامري التجريبية، ومعها ربط كل نوع قطعة بمنطقة.
 *
 * المخطط في صفحة القطع (docs/brief-v1.2.md، المرحلة 3) يعرض نقاط طبقة «كهرباء» فقط — الكهرباء
 * والبطارية، والمقصورة والتكييف — لأنها تخصص المركز الآن، وقطعها من كتالوج القطع الحالي
 * (src/data/part-categories.ts) بلا أسعار ولا مخزون. باقي المناطق باقية هنا لما يتوسع التخصص.
 */
import { PART_TYPES } from "./parts-dictionary";
import type { PartCategory } from "./parts-schema";

export interface DiagramZone {
  id: string;
  /** إحداثي ورقة المخطط — B2 … */
  ref: string;
  layer: string;
  name: string;
  x: number;
  y: number;
}

export const DIAGRAM_LAYERS = ["الكل", "بدي", "ميكانيكا", "كهرباء", "عضلات السيارة"];

export const DIAGRAM_ZONES: DiagramZone[] = [
  { id: "Z1", ref: "B2", layer: "ميكانيكا", name: "المحرك والتبريد", x: 150, y: 232 },
  { id: "Z2", ref: "A3", layer: "بدي", name: "البدي الأمامي والصدام", x: 84, y: 270 },
  { id: "Z3", ref: "C4", layer: "عضلات السيارة", name: "الفرامل وعضلات السيارة الأمامية", x: 240, y: 300 },
  { id: "Z4", ref: "C2", layer: "كهرباء", name: "الكهرباء والبطارية", x: 302, y: 200 },
  { id: "Z5", ref: "E1", layer: "كهرباء", name: "المقصورة والتكييف", x: 480, y: 140 },
  { id: "Z6", ref: "E4", layer: "ميكانيكا", name: "العادم والوقود", x: 530, y: 286 },
  { id: "Z7", ref: "G4", layer: "عضلات السيارة", name: "الفرامل وعضلات السيارة الخلفية", x: 664, y: 300 },
  { id: "Z8", ref: "H3", layer: "بدي", name: "البدي الخلفي والشنطة", x: 822, y: 238 },
];

/** المنطقة الافتراضية لكل فئة من القاموس */
const CATEGORY_ZONE: Record<PartCategory, string> = {
  engine: "Z1",
  cooling: "Z1",
  filters: "Z1",
  electrical: "Z4",
  ac: "Z5",
  mirrors: "Z5",
  fuel: "Z6",
  transmission: "Z6",
  brakes: "Z3",
  suspension: "Z3",
  steering: "Z3",
  wheels: "Z3",
  body: "Z2",
  lights: "Z2",
};

/** استثناءات: الخلفي في منطقتيه، والأبواب ومنظم الزجاج في المقصورة — للمراجعة مع المركز */
const KEY_ZONE: Record<string, string> = {
  rear_pads: "Z7",
  rear_shocks: "Z7",
  rear_arm: "Z7",
  rear_bumper: "Z8",
  trunk: "Z8",
  tail_lamp: "Z8",
  door: "Z5",
  door_handle: "Z5",
  window_regulator: "Z5",
  airbag: "Z5",
  clock_spring: "Z5",
  cabin_filter: "Z5",
};

export function zoneOfPart(key: string): string | undefined {
  const type = PART_TYPES.find((t) => t.key === key);
  if (!type) return undefined;
  return KEY_ZONE[key] ?? CATEGORY_ZONE[type.category];
}

/** أنواع القطع في منطقة — بترتيب القاموس */
export function partsInZone(zoneId: string): string[] {
  return PART_TYPES.filter((t) => zoneOfPart(t.key) === zoneId).map((t) => t.key);
}

/** طبقة تخصص المركز الحالي: كهرباء السيارات والمكيف */
export const ELECTRICAL_LAYER = "كهرباء";

/** نقاط المخطط المعروضة: مناطق طبقة «كهرباء» فقط، بترتيبها */
export const ELECTRICAL_ZONES: DiagramZone[] = DIAGRAM_ZONES.filter((zone) => zone.layer === ELECTRICAL_LAYER);

const AC_ZONE = "Z5";
const POWER_ZONE = "Z4";

/**
 * منطقة نوع من كتالوج القطع الحالي: المكيف في «المقصورة والتكييف»، ومعه ما مكانه داخل المقصورة
 * (استثناءات KEY_ZONE مثل ماكينة القزاز وشريحة البوري)، وباقي الكهرباء في «الكهرباء والبطارية».
 */
export function zoneOfCatalogType(type: { key: string; category_key: string }): string {
  const exception = KEY_ZONE[type.key];
  if (exception && ELECTRICAL_ZONES.some((zone) => zone.id === exception)) return exception;
  return type.category_key === "ac" ? AC_ZONE : POWER_ZONE;
}

export interface ZoneGroup<C, T> {
  category: C;
  types: T[];
}

/**
 * قطع منطقة مجموعةً بفئاتها. فئة المنطقة نفسها أولاً (المكيف في منطقة التكييف)، ثم الباقي
 * بترتيب الكتالوج. الفئات والأنواع تدخل مرتبة كما يعرضها الكتالوج.
 */
export function catalogGroupsInZone<C extends { key: string }, T extends { key: string; category_key: string }>(
  zoneId: string,
  categories: readonly C[],
  types: readonly T[],
): ZoneGroup<C, T>[] {
  const groups = categories
    .map((category) => ({ category, types: types.filter((t) => t.category_key === category.key && zoneOfCatalogType(t) === zoneId) }))
    .filter((group) => group.types.length > 0);
  const own = zoneId === AC_ZONE ? "ac" : null;
  return [...groups.filter((g) => g.category.key === own), ...groups.filter((g) => g.category.key !== own)];
}
