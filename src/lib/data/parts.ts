/**
 * متجر القطع: الأنواع والثوابت والدوال الصافية (آمنة لمكوّنات العميل). القراءة في parts.server.ts.
 */
import type { GradeKey } from "@/data/grades";
import { OUT_OF_SCOPE_MESSAGE, type PartCategoryRow } from "@/data/part-categories";
import { AVAILABILITY_LINES, type PartOfferRow } from "@/data/part-offers";
import type { PartSystemKey, PartSystemRow } from "@/data/part-systems";
import { BORDERLINE_PART_KEYS, type PartTypeRow } from "@/data/part-types";
import type { SearchAliasRow } from "@/data/search-aliases";

export type { DiagramZoneRow } from "@/data/diagram-zones";
export type { PartCategoryKey, PartCategoryRow } from "@/data/part-categories";
export type { PartOfferRow } from "@/data/part-offers";
export type { PartSystemIcon, PartSystemKey, PartSystemRow } from "@/data/part-systems";
export type { DiagramZoneId, PartScopeNote, PartTypeRow } from "@/data/part-types";
export type { SearchAliasRow, SearchAliasTargetKind } from "@/data/search-aliases";
export { AVAILABILITY_LINES, BORDERLINE_PART_KEYS, OUT_OF_SCOPE_MESSAGE };

export interface PartsCatalog {
  /** الأنظمة الأربعة بترتيبها */
  systems: PartSystemRow[];
  /** الفئات المنشورة بترتيبها */
  categories: PartCategoryRow[];
  /** الأنواع المنشورة: بترتيب فئاتها ثم ترتيبها داخل الفئة */
  types: PartTypeRow[];
  /** كلمات يعطي بحثها رسالة خارج النطاق: القائمة اليدوية وأسماء غير المنشور ومرادفاته */
  outOfScopeTerms: string[];
  /** كلمات بحث توصل لقسم أو وجهة (متجر المفاتيح، الحجز) لا لقطعة — للبحث فقط، وعمودها `term` لا يُعرض */
  searchAliases: SearchAliasRow[];
}

export function offerFor(offers: readonly PartOfferRow[], partKey: string, grade: GradeKey): PartOfferRow | null {
  return offers.find((o) => o.part_key === partKey && o.grade === grade) ?? null;
}

/** سطر التوفر في صفحة القطعة */
export function availabilityLine(offer: Pick<PartOfferRow, "available"> | null): string {
  if (!offer || offer.available === null) return AVAILABILITY_LINES.unknown;
  return offer.available ? AVAILABILITY_LINES.yes : AVAILABILITY_LINES.no;
}

export function categoriesOfSystem(categories: readonly PartCategoryRow[], system: PartSystemKey): PartCategoryRow[] {
  return categories.filter((c) => c.system === system);
}

export function typesOfCategory(types: readonly PartTypeRow[], category: string): PartTypeRow[] {
  return types.filter((t) => t.category_key === category);
}

/** صف «القطع الشائعة» بترتيبه */
export function commonTypes(types: readonly PartTypeRow[]): PartTypeRow[] {
  return types.filter((t) => t.common);
}
