/**
 * الضمان: الأنواع والدوال الصافية (آمنة لمكوّنات العميل). القراءة في warranty.server.ts.
 */
import type { GradeKey } from "@/data/grades";
import type { PartCategoryKey } from "@/data/part-categories";
import { WARRANTY_PENDING_LINE, type WarrantyRuleRow } from "@/data/warranty-rules";
import { monthsWord } from "@/lib/format";

export type { WarrantyRuleRow } from "@/data/warranty-rules";
export { WARRANTY_PENDING_LINE } from "@/data/warranty-rules";

/** مدة الضمان بالأشهر لفئة وجودة، أو null إن لم تُحدَّد في الجدول (فلا تُكتب مدة) */
export function warrantyMonthsFor(rules: readonly WarrantyRuleRow[], category: PartCategoryKey, grade: GradeKey): number | null {
  return rules.find((r) => r.category_key === category && r.grade_key === grade)?.months ?? null;
}

/** «ضمان 3 أشهر»، أو سطر «مدة الضمان تتحدد مع تأكيد السعر» ما دامت المدة غير محددة */
export function warrantyLabel(months: number | null): string {
  return months === null ? WARRANTY_PENDING_LINE : `ضمان ${monthsWord(months)}`;
}
