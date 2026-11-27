/**
 * جدول warranty_rules — مدة الضمان بالأشهر لكل فئة قطعة وجودة. الضمان مكتوب ويشمل القطعة
 * والتركيب عندنا. المدد من هذا الملف فقط، ولا تُكتب في الشاشات. كلها ٣ أشهر الآن.
 */
import type { GradeKey } from "./grades";
import type { PartCategoryKey } from "./part-categories";

export interface WarrantyRuleRow {
  category_key: PartCategoryKey;
  grade_key: GradeKey;
  months: number;
}

export const WARRANTY_RULES: readonly WarrantyRuleRow[] = [
  { category_key: "battery_charging", grade_key: "agency", months: 3 },
  { category_key: "battery_charging", grade_key: "first", months: 3 },
  { category_key: "ignition", grade_key: "agency", months: 3 },
  { category_key: "ignition", grade_key: "first", months: 3 },
  { category_key: "sensors", grade_key: "agency", months: 3 },
  { category_key: "sensors", grade_key: "first", months: 3 },
  { category_key: "lights_fuses", grade_key: "agency", months: 3 },
  { category_key: "lights_fuses", grade_key: "first", months: 3 },
  { category_key: "motors_fans", grade_key: "agency", months: 3 },
  { category_key: "motors_fans", grade_key: "first", months: 3 },
  { category_key: "ac", grade_key: "agency", months: 3 },
  { category_key: "ac", grade_key: "first", months: 3 },
];
