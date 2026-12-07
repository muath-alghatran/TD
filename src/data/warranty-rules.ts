/**
 * جدول warranty_rules — مدة الضمان بالأشهر لكل فئة قطعة وجودة. الضمان مكتوب ويشمل القطعة
 * والتركيب عندنا. المدد من هذا الملف فقط، ولا تُكتب في الشاشات.
 *
 * TODO_OWNER: المالك لم يحدد المدد بعد، فكلها null — والشاشات تعرض مكانها
 * «مدة الضمان تتحدد مع تأكيد السعر». ضع عدد الأشهر في أي صف فتظهر مدته مكان السطر.
 */
import type { GradeKey } from "./grades";
import type { PartCategoryKey } from "./part-categories";

export interface WarrantyRuleRow {
  category_key: PartCategoryKey;
  grade_key: GradeKey;
  /** null = لم تُحدَّد بعد */
  months: number | null;
}

/** صف لكل فئة منشورة × جودة */
export const WARRANTY_RULES: readonly WarrantyRuleRow[] = [
  { category_key: "electrical", grade_key: "agency", months: null },
  { category_key: "electrical", grade_key: "first", months: null },
  { category_key: "lights", grade_key: "agency", months: null },
  { category_key: "lights", grade_key: "first", months: null },
  { category_key: "ac", grade_key: "agency", months: null },
  { category_key: "ac", grade_key: "first", months: null },
  { category_key: "suspension", grade_key: "agency", months: null },
  { category_key: "suspension", grade_key: "first", months: null },
  { category_key: "steering", grade_key: "agency", months: null },
  { category_key: "steering", grade_key: "first", months: null },
  { category_key: "cooling", grade_key: "agency", months: null },
  { category_key: "cooling", grade_key: "first", months: null },
  { category_key: "brakes", grade_key: "agency", months: null },
  { category_key: "brakes", grade_key: "first", months: null },
  { category_key: "engine", grade_key: "agency", months: null },
  { category_key: "engine", grade_key: "first", months: null },
  { category_key: "fuel", grade_key: "agency", months: null },
  { category_key: "fuel", grade_key: "first", months: null },
  { category_key: "filters", grade_key: "agency", months: null },
  { category_key: "filters", grade_key: "first", months: null },
];

/** يُعرض مكان المدة ما دامت غير محددة */
export const WARRANTY_PENDING_LINE = "مدة الضمان تتحدد مع تأكيد السعر";
