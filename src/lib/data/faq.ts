import "server-only";
import type { FaqRow, FaqScope } from "@/data/faq";
import { readTable } from "@/lib/db/content";
import { defineReader } from "./define";
import { readSite, towScopeLine } from "./site";
import { TAGS } from "./tags";

export type { FaqRow, FaqScope } from "@/data/faq";

/** أسئلة نطاق معيّن بترتيبها. النطاق home أهم ثلاثة (الرئيسية والهوية)، وsupport القائمة الكاملة */
export const listFaq = defineReader("listFaq", [TAGS.content, TAGS.settings], async (scope: FaqScope): Promise<FaqRow[]> => {
  const [rows, site] = await Promise.all([
    readTable("faq", {
      columns: ["id", "scopes", "q", "a", "sort"],
      filters: [{ column: "scopes", op: "contains", value: [scope] }],
      order: [{ column: "sort" }, { column: "id" }],
    }),
    readSite(),
  ]);
  // متغيرات الموقع في الإجابات: سياسة السطحة ونطاقها من جدول site، فلا تُكتب مرتين
  const values: Record<string, string> = { tow_policy: site.tow_policy, tow_scope: towScopeLine(site) };
  return (rows as unknown as FaqRow[]).map((row) => fillFaq(row, values));
});

/** يعبّي متغيرات السؤال والإجابة — {vehicle} {years} في أسئلة التصفية، وما لا قيمة له يبقى كما هو */
export function fillFaq(row: FaqRow, values: Record<string, string>): FaqRow {
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
  return { ...row, q: fill(row.q), a: fill(row.a) };
}
