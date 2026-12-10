import { SITE, type SiteRow } from "@/data/site";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { OpeningPeriod, SiteRow } from "@/data/site";

/** بيانات المنشأة والتواصل والدوام */
export const getSite = defineReader("getSite", TAGS.content, (): SiteRow => SITE);

/** نطاق السطحة كاملاً: «لتعطل التشغيل وأعطال… ، لا للحوادث» — بلا نقطة في آخره */
export function towScopeLine(site: Pick<SiteRow, "tow_scope" | "tow_excludes">): string {
  return `${site.tow_scope}، ${site.tow_excludes}`;
}
