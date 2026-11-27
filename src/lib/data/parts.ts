import {
  OUT_OF_SCOPE_MESSAGE,
  OUT_OF_SCOPE_TERMS,
  PART_CATEGORIES,
  PART_TYPES,
  type PartCategoryRow,
  type PartTypeRow,
} from "@/data/part-categories";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { PartCategoryKey, PartCategoryRow, PartTypeRow } from "@/data/part-categories";
export { OUT_OF_SCOPE_MESSAGE };

export interface PartsCatalog {
  categories: PartCategoryRow[];
  types: PartTypeRow[];
  outOfScopeTerms: string[];
}

/** فئات قطع الكهرباء والمكيف وأنواعها وكلمات خارج النطاق — بترتيب العرض */
export const getPartsCatalog = defineReader("getPartsCatalog", TAGS.content, (): PartsCatalog => ({
  categories: [...PART_CATEGORIES].sort((a, b) => a.sort - b.sort),
  types: [...PART_TYPES].sort((a, b) => a.sort - b.sort),
  outOfScopeTerms: [...OUT_OF_SCOPE_TERMS],
}));
