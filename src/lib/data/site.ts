import { SITE, type SiteRow } from "@/data/site";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { OpeningPeriod, SiteRow } from "@/data/site";

/** بيانات المنشأة والتواصل والدوام */
export const getSite = defineReader("getSite", TAGS.content, (): SiteRow => SITE);
