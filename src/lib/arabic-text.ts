/**
 * تطبيع النص العربي للمقارنة والبحث — لا للعرض. يوحّد الكتابات الشائعة
 * («اكورد» = «أكورد»، «النترا» = «إلنترا»، «٢٠٢٢» = «2022») حتى يجد العميل
 * ما يقصده كيفما كتبه.
 */
import { toLatinDigits } from "./format";

export function normalizeArabic(text: string): string {
  return toLatinDigits(text)
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/[ىئ]/g, "ي")
    .replace(/ؤ/g, "و")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * نص البحث: التطبيع نفسه، ومعه حذف الرموز (تبقى الحروف والأرقام والمسافات) والهمزة المفردة
 * («كهربا» = «كهرباء»، «لي هوا» = «لي هواء»). للبحث عن قطعة فقط: normalizeArabic لا تتغير لبقية
 * من يستعملها (منتقي السيارة وغيره).
 */
export function searchableArabic(text: string): string {
  return normalizeArabic(text)
    .replace(/ء/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** أقصر كلمة يُحذف منها «ال» أو الهاء الأخيرة: «الي» و«ميه» تبقيان كما هما */
const AFFIX_MIN_LENGTH = 4;

/** «ال» التعريف في أول الكلمة («المكيف» = «مكيف») — على كلمة مطبَّعة */
export function stripDefiniteArticle(word: string): string {
  return word.length >= AFFIX_MIN_LENGTH && word.startsWith("ال") ? word.slice(2) : word;
}

/**
 * التاء المربوطة والهاء في آخر الكلمة («شمعة» = «شمعه» = «شمع») — على كلمة مطبَّعة، والتطبيع
 * سبق أن كتب التاء المربوطة هاءً.
 */
export function stripFinalHaa(word: string): string {
  return word.length >= AFFIX_MIN_LENGTH && word.endsWith("ه") ? word.slice(0, -1) : word;
}

/** صيغة الكلمة المطبَّعة للمقارنة: بلا «ال» في أولها ولا هاء في آخرها */
export function canonicalArabicWord(word: string): string {
  return stripFinalHaa(stripDefiniteArticle(word));
}

/** كلمات النص بصيغة المقارنة: «البطاريه» و«بطارية» كلمة واحدة، و«أذرعة» = «اذرعه» */
export function canonicalArabicWords(text: string): string[] {
  return searchableArabic(text).split(" ").filter(Boolean).map(canonicalArabicWord);
}
