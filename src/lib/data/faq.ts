import { FAQ, type FaqRow, type FaqScope } from "@/data/faq";
import { SITE } from "@/data/site";
import { defineReader } from "./define";
import { towScopeLine } from "./site";
import { TAGS } from "./tags";

export type { FaqRow, FaqScope } from "@/data/faq";

/** متغيرات الموقع في الإجابات: سياسة السطحة ونطاقها من جدول site، فلا تُكتب مرتين */
const SITE_VALUES: Record<string, string> = { tow_policy: SITE.tow_policy, tow_scope: towScopeLine(SITE) };

/** أسئلة نطاق معيّن بترتيبها. النطاق home أهم ثلاثة (الرئيسية والهوية)، وsupport القائمة الكاملة */
export const listFaq = defineReader("listFaq", TAGS.content, (scope: FaqScope): FaqRow[] =>
  FAQ.filter((f) => f.scopes.includes(scope))
    .sort((a, b) => a.sort - b.sort)
    .map((row) => fillFaq(row, SITE_VALUES)),
);

/** يعبّي متغيرات السؤال والإجابة — {vehicle} {years} في أسئلة التصفية، وما لا قيمة له يبقى كما هو */
export function fillFaq(row: FaqRow, values: Record<string, string>): FaqRow {
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
  return { ...row, q: fill(row.q), a: fill(row.a) };
}
