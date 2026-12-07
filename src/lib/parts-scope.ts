/**
 * قطع المتجر في /parts: كل الأنواع المنشورة في الأنظمة الأربعة (src/data/part-types.ts). يبني
 * فهرس البحث بمحرك البحث نفسه (الأخطاء الإملائية واللهجة والكلمات الملتصقة)، ويعرف الكلمات
 * الخارجة عن النطاق (داخل المكينة والقير، البدي، الترصيص، والقطع الحدّية) فيعطي رسالتها بدل
 * نتيجة فاضية، ويعرف أسماء الأنظمة والفئات («عضلات»، «ميزان»، «فرامل») فيفتح قسمها.
 */
import type { PartCategoryRow } from "@/data/part-categories";
import type { PartSystemKey, PartSystemRow } from "@/data/part-systems";
import type { PartTypeRow } from "@/data/part-types";
import { buildPartIndex, searchParts, searchTokens, type PartIndex, type PartSearchResult } from "./part-search";
import type { PartType } from "./parts-schema";

/** صف القطعة بشكل نوع القاموس الذي يفهمه محرك البحث */
export function toSearchType(row: PartTypeRow): PartType {
  return {
    key: row.key,
    name: row.name,
    category: row.category_key,
    synonyms: row.synonyms,
    nameEn: "",
    confidence: "high",
    // الشائعة ترجح عند التعادل
    sourceRows: row.common ? 30 : 5,
  };
}

export function buildScopeIndex(types: readonly PartTypeRow[]): PartIndex {
  return buildPartIndex(types.map(toSearchType));
}

/** هل في البحث كلمة خارج النطاق؟ مطابقة كلمات كاملة (أو عبارة متتالية) بعد توحيد الكتابة */
export function isOutOfScope(query: string, terms: readonly string[]): boolean {
  const words = searchTokens(query);
  if (words.length === 0) return false;
  return terms.some((term) => {
    const t = searchTokens(term);
    if (t.length === 0) return false;
    for (let i = 0; i + t.length <= words.length; i++) {
      if (t.every((w, j) => words[i + j] === w)) return true;
    }
    return false;
  });
}

export type ScopeSearch = PartSearchResult & {
  /** لا نتيجة بين القطع المنشورة، والبحث فيه كلمة خارج النطاق */
  outOfScope: boolean;
};

/** تطابق قوي: الاسم أو مرادف بالضبط أو بادئته — لا تشابه حروف («صدام» تشبه «صمام» ولا تعنيها) */
export const STRONG_MATCH = 85;

/**
 * البحث في القطع المنشورة. كلمة خارج النطاق تعطي رسالتها إلا إذا طابق البحث قطعة منشورة تطابقاً
 * قوياً («غطاء المكينة» غطاء المكينة البلاستيك، لا الكبوت) — والتشابه الإملائي وحده لا يكفي.
 */
export function searchInScope(query: string, index: PartIndex, outOfScopeTerms: readonly string[]): ScopeSearch {
  const result = searchParts(query, 7, index);
  const strong = result.best !== null && result.best.score >= STRONG_MATCH;
  if (!strong && isOutOfScope(query, outOfScopeTerms)) {
    return { best: null, near: [], failed: true, outOfScope: true };
  }
  return { ...result, outOfScope: false };
}

/** نتيجة بحث هي قسم من المتجر: نظام كامل، أو فئة داخل نظام */
export interface SectionHit {
  system: PartSystemKey;
  /** الفئة المطابقة، وnull حين المطابق النظام نفسه */
  category: string | null;
  name: string;
  /** اسم النظام حين المطابق فئة فيه */
  within: string | null;
}

/** كلمات في أسماء الأقسام لا تدل على قسم وحدها («السيارة»، «العامة») */
const SECTION_FILLER = new Set(["سيار", "عام"]);
/** أقصر ما يُعدّ بداية كلمة من اسم القسم أثناء الكتابة */
const SECTION_PREFIX_MIN = 3;

/** كلمات اسم القسم للمطابقة: كلماته، ومعها ما بعد واو العطف («وعضلات» = «عضلات») */
function sectionWords(name: string): string[] {
  return searchTokens(name).flatMap((w) => (w.length > 3 && w.startsWith("و") ? [w, ...searchTokens(w.slice(1))] : [w]));
}

/** كل كلمات البحث من اسم القسم (كاملة أو بدايتها)، وواحدة منها على الأقل تدل عليه */
function matchesSection(words: readonly string[], name: string): boolean {
  const own = sectionWords(name);
  let telling = false;
  for (const w of words) {
    const found = own.filter((o) => o === w || (w.length >= SECTION_PREFIX_MIN && o.startsWith(w)));
    if (found.length === 0) return false;
    if (found.some((o) => !SECTION_FILLER.has(o))) telling = true;
  }
  return telling;
}

/**
 * الأقسام التي يسميها البحث: النظام إذا طابق اسمه، وإلا فئاته المطابقة. البحث الذي فيه كلمة من غير
 * اسم القسم («قماش فرامل») ليس اسم قسم، فلا يطابق.
 */
export function matchSections(query: string, systems: readonly PartSystemRow[], categories: readonly PartCategoryRow[]): SectionHit[] {
  const words = searchTokens(query);
  if (words.length === 0) return [];
  const hits: SectionHit[] = [];
  for (const s of systems) {
    if (matchesSection(words, s.name)) {
      hits.push({ system: s.key, category: null, name: s.name, within: null });
      continue;
    }
    for (const c of categories) {
      if (c.system === s.key && matchesSection(words, c.name)) hits.push({ system: s.key, category: c.key, name: c.name, within: s.name });
    }
  }
  return hits;
}

/** رابط القسم في صفحة القطع: النظام مفتوح، وفئته إن كانت */
export function sectionHref(hit: Pick<SectionHit, "system" | "category">): string {
  return `/parts?system=${hit.system}${hit.category ? `&cat=${hit.category}` : ""}`;
}

/** الفئة باسمها */
export function categoryLabel(categories: readonly PartCategoryRow[], key: string): string {
  return categories.find((c) => c.key === key)?.name ?? "";
}
