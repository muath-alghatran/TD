/**
 * قطع المتجر في /parts: كل الأنواع المنشورة في الأنظمة الأربعة (src/data/part-types.ts). يبني
 * فهرس البحث بمحرك البحث نفسه (الأخطاء الإملائية واللهجة والكلمات الملتصقة)، ويعرف الكلمات
 * الخارجة عن النطاق (داخل المكينة والقير، البدي، الترصيص، والقطع الحدّية) فيعطي رسالتها بدل
 * نتيجة فاضية، ويعرف أسماء الأنظمة والفئات («عضلات»، «ميزان»، «فرامل») فيفتح قسمها، ويعرف كلمات
 * جدول search_aliases («ريموت»، «كمبيوتر»، «وزن اذرعة») فيعطي وجهتها: قسم، أو متجر المفاتيح، أو حجز.
 * قاعدة برومت v2.1: كل كلمة سوق تنتهي بقطعة منشورة أو وجهة أو رسالة خارج النطاق — searchStore.
 */
import type { PartCategoryRow } from "@/data/part-categories";
import type { PartSystemKey, PartSystemRow } from "@/data/part-systems";
import type { PartTypeRow } from "@/data/part-types";
import type { SearchAliasRow } from "@/data/search-aliases";
import { searchableArabic } from "./arabic-text";
import { buildPartIndex, searchParts, searchTokens, type PartIndex, type PartMatch, type PartSearchResult } from "./part-search";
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

/** هل كلمات العبارة متتالية في كلمات البحث؟ («وزن اذرعة» في «ابي وزن اذرعة كامري») */
function containsPhrase(words: readonly string[], phrase: readonly string[]): boolean {
  if (phrase.length === 0) return false;
  for (let i = 0; i + phrase.length <= words.length; i++) {
    if (phrase.every((w, j) => words[i + j] === w)) return true;
  }
  return false;
}

/** هل في البحث كلمة خارج النطاق؟ مطابقة كلمات كاملة (أو عبارة متتالية) بعد توحيد الكتابة */
export function isOutOfScope(query: string, terms: readonly string[]): boolean {
  const words = searchTokens(query);
  if (words.length === 0) return false;
  return terms.some((term) => containsPhrase(words, searchTokens(term)));
}

/**
 * صفوف search_aliases التي يسميها البحث، بترتيبها: كلمات الصف عبارة متتالية في البحث بعد توحيد
 * الكتابة. والكلمة المخفية تكفي أن تكون داخل كلمة من البحث (مع لاحقة جمع أو حرف ملتصق أو زائد)
 * حتى لا تنتهي أي كتابة لها برسالة «ما لقينا» التي تردّد ما كُتب.
 */
export function matchAliases(query: string, aliases: readonly SearchAliasRow[]): SearchAliasRow[] {
  const words = searchTokens(query);
  if (words.length === 0) return [];
  const written = searchableArabic(query).split(" ");
  return aliases
    .filter((alias) => {
      const phrase = searchTokens(alias.term);
      if (alias.hidden && phrase.length === 1) return written.some((w) => w.includes(phrase[0]));
      return containsPhrase(words, phrase);
    })
    .sort((a, b) => a.sort - b.sort);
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

/** وجهة خارج رف القطع: متجر المفاتيح، أو حجز خدمة */
export interface DestinationHit {
  href: string;
  /** اسم الوجهة نفسها، لا الكلمة التي كُتبت */
  label: string;
  hint: string | null;
}

/** وسم الوجهة في النتيجة: الحجز «حجز»، وغيره متجر */
export function destinationTag(href: string): string {
  return href.startsWith("/booking") ? "حجز" : "متجر";
}

/** القسم الذي يوصل له صف من search_aliases، أو null إذا نظامه أو فئته غير منشورة */
function aliasSection(alias: SearchAliasRow, systems: readonly PartSystemRow[], categories: readonly PartCategoryRow[]): SectionHit | null {
  if (alias.target_kind === "system") {
    const system = systems.find((s) => s.key === alias.target);
    return system ? { system: system.key, category: null, name: system.name, within: null } : null;
  }
  const category = categories.find((c) => c.key === alias.target);
  const system = category && systems.find((s) => s.key === category.system);
  return category && system ? { system: system.key, category: category.key, name: category.name, within: system.name } : null;
}

/** ما يعرضه بحث المتجر، بترتيب العرض: الوجهات، ثم الأقسام، ثم القطع */
export interface StoreSearch {
  /** رسالة «خارج النطاق» وحدها، بلا نتائج */
  outOfScope: boolean;
  destinations: DestinationHit[];
  sections: SectionHit[];
  parts: PartMatch[];
  /** أول القطع «أفضل تطابق» */
  hasBest: boolean;
  /** لا قطعة ولا قسم ولا وجهة ولا رسالة خارج النطاق — يطلع «ما لقينا» */
  failed: boolean;
  /** بحث فاشل فيه كلمة تُسجَّل في الطلب غير الملبّى (قاعدة 8): الوجهة والقسم وخارج النطاق جواب لا فشل */
  gap: boolean;
}

export interface StoreSearchSource {
  systems: readonly PartSystemRow[];
  categories: readonly PartCategoryRow[];
  outOfScopeTerms: readonly string[];
  searchAliases: readonly SearchAliasRow[];
}

/**
 * بحث المتجر كله في مكان واحد. كلمة خارج النطاق رسالتها تغلب (إلا مع تطابق قوي لقطعة منشورة). ومع
 * كلمة من search_aliases وجهتها أول النتائج، ولا تُعرض معها إلا القطع المطابقة تطابقاً قوياً: التشابه
 * الإملائي وحده («كمبيوتر» ≈ «كمبروسر») ليس جواباً. ومع اسم قسم لا تُعرض القطع القريبة بالتشابه وحده.
 */
export function searchStore(query: string, index: PartIndex, source: StoreSearchSource): StoreSearch {
  const found = searchInScope(query, index, source.outOfScopeTerms);
  if (found.outOfScope) return { outOfScope: true, destinations: [], sections: [], parts: [], hasBest: false, failed: false, gap: false };

  const aliases = matchAliases(query, source.searchAliases);
  const destinations: DestinationHit[] = [];
  const sections: SectionHit[] = [];
  const addSection = (hit: SectionHit | null) => {
    if (hit && !sections.some((s) => s.system === hit.system && s.category === hit.category)) sections.push(hit);
  };
  for (const alias of aliases) {
    if (alias.target_kind !== "link") addSection(aliasSection(alias, source.systems, source.categories));
    else if (!destinations.some((d) => d.href === alias.target)) destinations.push({ href: alias.target, label: alias.label ?? "", hint: alias.hint });
  }
  for (const hit of matchSections(query, source.systems, source.categories)) addSection(hit);

  const ranked = [...(found.best ? [found.best] : []), ...found.near];
  let parts: PartMatch[] = [];
  if (aliases.length > 0) parts = ranked.filter((m) => m.score >= STRONG_MATCH);
  else if (found.best || sections.length === 0) parts = ranked;

  const failed = destinations.length + sections.length + parts.length === 0;
  return {
    outOfScope: false,
    destinations,
    sections,
    parts,
    hasBest: aliases.length === 0 && found.best !== null && parts[0] === found.best,
    failed,
    gap: failed && found.failed,
  };
}

/** رابط القسم في صفحة القطع: النظام مفتوح، وفئته إن كانت */
export function sectionHref(hit: Pick<SectionHit, "system" | "category">): string {
  return `/parts?system=${hit.system}${hit.category ? `&cat=${hit.category}` : ""}`;
}

/** الفئة باسمها */
export function categoryLabel(categories: readonly PartCategoryRow[], key: string): string {
  return categories.find((c) => c.key === key)?.name ?? "";
}
