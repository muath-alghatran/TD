import { FAQ, type FaqRow, type FaqScope } from "@/data/faq";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { FaqRow, FaqScope } from "@/data/faq";

/** أسئلة نطاق معيّن بترتيبها */
export const listFaq = defineReader("listFaq", TAGS.content, (scope: FaqScope): FaqRow[] =>
  FAQ.filter((f) => f.scopes.includes(scope)).sort((a, b) => a.sort - b.sort),
);

/** يعبّي متغيرات السؤال والإجابة — {vehicle} {years} في أسئلة التصفية */
export function fillFaq(row: FaqRow, values: Record<string, string>): FaqRow {
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
  return { ...row, q: fill(row.q), a: fill(row.a) };
}
