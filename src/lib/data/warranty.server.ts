import "server-only";
import type { WarrantyRuleRow } from "@/data/warranty-rules";
import { readTable } from "@/lib/db/content";
import { defineReader } from "./define";
import { TAGS } from "./tags";

/** قواعد الضمان بترتيب الفئات ثم الجودات (كما في src/data/warranty-rules.ts) */
export async function readWarrantyRules(): Promise<WarrantyRuleRow[]> {
  const [rules, categories, grades] = await Promise.all([
    readTable("warranty_rules", { columns: ["category_key", "grade_key", "months"] }),
    readTable("part_categories", { columns: ["key", "sort"] }),
    readTable("grades", { columns: ["key", "sort"] }),
  ]);
  const categoryOrder = new Map(categories.map((c) => [c.key, c.sort]));
  const gradeOrder = new Map(grades.map((g) => [g.key, g.sort]));
  const rank = (map: Map<string, number>, key: string) => map.get(key) ?? Number.MAX_SAFE_INTEGER;
  return (rules as unknown as WarrantyRuleRow[]).sort(
    (a, b) =>
      rank(categoryOrder, a.category_key) - rank(categoryOrder, b.category_key) ||
      rank(gradeOrder, a.grade_key) - rank(gradeOrder, b.grade_key) ||
      a.category_key.localeCompare(b.category_key) ||
      a.grade_key.localeCompare(b.grade_key),
  );
}

export const listWarrantyRules = defineReader("listWarrantyRules", TAGS.content, readWarrantyRules);
