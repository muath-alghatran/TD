import type { GradeKey } from "@/data/grades";
import type { PartCategoryKey } from "@/data/part-categories";
import { WARRANTY_RULES, type WarrantyRuleRow } from "@/data/warranty-rules";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { WarrantyRuleRow } from "@/data/warranty-rules";

export const listWarrantyRules = defineReader("listWarrantyRules", TAGS.content, (): WarrantyRuleRow[] => [...WARRANTY_RULES]);

/** مدة الضمان بالأشهر لفئة وجودة، أو null إن لم تُحدَّد في الجدول (فلا تُكتب مدة) */
export function warrantyMonthsFor(rules: readonly WarrantyRuleRow[], category: PartCategoryKey, grade: GradeKey): number | null {
  return rules.find((r) => r.category_key === category && r.grade_key === grade)?.months ?? null;
}
