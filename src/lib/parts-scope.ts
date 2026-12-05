/**
 * قطع المتجر في /parts: كل الأنواع المنشورة في الأنظمة الأربعة (src/data/part-types.ts). يبني
 * فهرس البحث بمحرك البحث نفسه (الأخطاء الإملائية واللهجة والكلمات الملتصقة)، ويعرف الكلمات
 * الخارجة عن النطاق (داخل المكينة والقير، البدي، الترصيص، والقطع الحدّية) فيعطي رسالتها بدل
 * نتيجة فاضية.
 */
import type { PartCategoryRow } from "@/data/part-categories";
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

/** الفئة باسمها */
export function categoryLabel(categories: readonly PartCategoryRow[], key: string): string {
  return categories.find((c) => c.key === key)?.name ?? "";
}
