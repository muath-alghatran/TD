import {
  OUT_OF_SCOPE_MESSAGE,
  OUT_OF_SCOPE_TERMS,
  PART_CATEGORIES,
  type PartCategoryRow,
} from "@/data/part-categories";
import { DIAGRAM_ZONE_ROWS, type DiagramZoneRow } from "@/data/diagram-zones";
import { AVAILABILITY_LINES, PART_OFFERS, type PartOfferRow } from "@/data/part-offers";
import { PART_SYSTEMS, type PartSystemKey, type PartSystemRow } from "@/data/part-systems";
import { BORDERLINE_PART_KEYS, PART_TYPES, type PartTypeRow } from "@/data/part-types";
import { SEARCH_ALIASES, type SearchAliasRow } from "@/data/search-aliases";
import type { GradeKey } from "@/data/grades";
import { defineReader } from "./define";
import { TAGS } from "./tags";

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

function buildCatalog(): PartsCatalog {
  const categories = PART_CATEGORIES.filter((c) => c.published).sort((a, b) => a.sort - b.sort);
  const order = new Map(categories.map((c, i) => [c.key, i]));
  const types = PART_TYPES.filter((t) => t.published && order.has(t.category_key)).sort(
    (a, b) => order.get(a.category_key)! - order.get(b.category_key)! || a.sort - b.sort,
  );
  const hidden = PART_TYPES.filter((t) => !t.published).flatMap((t) => [t.name, ...t.synonyms]);
  return {
    systems: [...PART_SYSTEMS].sort((a, b) => a.sort - b.sort),
    categories,
    types,
    outOfScopeTerms: [...new Set([...OUT_OF_SCOPE_TERMS, ...hidden])],
    searchAliases: [...SEARCH_ALIASES].sort((a, b) => a.sort - b.sort),
  };
}

/** أنظمة المتجر الأربعة وفئاتها وقطعها المنشورة، وكلمات خارج النطاق — بترتيب العرض */
export const getPartsCatalog = defineReader("getPartsCatalog", TAGS.content, buildCatalog);

/** نوع قطعة منشور بمفتاحه، أو null */
export const getPartType = defineReader("getPartType", TAGS.content, (key: string): PartTypeRow | null =>
  PART_TYPES.find((t) => t.key === key && t.published) ?? null,
);

/** نقاط مخطط السيارة العشر بترتيبها */
export const listDiagramZones = defineReader("listDiagramZones", TAGS.content, (): DiagramZoneRow[] =>
  [...DIAGRAM_ZONE_ROWS].sort((a, b) => a.n - b.n),
);

/** كل الأنواع بما فيها غير المنشور — للتقرير ولوحة التحكم القادمة */
export const listAllPartTypes = defineReader("listAllPartTypes", TAGS.content, (): PartTypeRow[] => [...PART_TYPES]);

/** عروض القطع المنشورة بالجودتين (السعر والضمان فارغان حتى يعبّيهما المالك) */
export const listPartOffers = defineReader("listPartOffers", [TAGS.content, TAGS.prices], (): PartOfferRow[] => [...PART_OFFERS]);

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

export function typesOfSystem(types: readonly PartTypeRow[], system: PartSystemKey): PartTypeRow[] {
  return types.filter((t) => t.system === system);
}

/** صف «القطع الشائعة» بترتيبه */
export function commonTypes(types: readonly PartTypeRow[]): PartTypeRow[] {
  return types.filter((t) => t.common);
}
