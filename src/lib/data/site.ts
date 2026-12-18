import "server-only";
import { SITE, type SiteRow } from "@/data/site";
import { readTable } from "@/lib/db/content";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { OpeningPeriod, SiteRow } from "@/data/site";

/** أعمدة SiteRow في src/data/site.ts (بلا id وupdated_at) */
export const SITE_COLUMNS = [
  "name_ar",
  "name_en",
  "code",
  "legal_name",
  "unified_number",
  "city",
  "whatsapp",
  "phone_e164",
  "phone_display",
  "map_url",
  "address",
  "vat_inclusive",
  "business_platform_id",
  "municipal_license",
  "closed_weekdays",
  "opening_periods",
  "reply_within_hours",
  "tow_policy",
  "tow_scope",
  "tow_excludes",
] as const satisfies readonly (keyof SiteRow)[];

/** صف المركز — من القاعدة، والبذرة إن لم يوجد الصف */
export async function readSite(): Promise<SiteRow> {
  const [row] = await readTable("site", { columns: SITE_COLUMNS, limit: 1 });
  return row ? (row as unknown as SiteRow) : structuredClone(SITE);
}

/** بيانات المنشأة والتواصل والدوام (يتزامن مع إعدادَي center وhours في القاعدة) */
export const getSite = defineReader("getSite", [TAGS.content, TAGS.settings], readSite);

/** نطاق السطحة كاملاً: «لتعطل التشغيل وأعطال… ، لا للحوادث» — بلا نقطة في آخره */
export function towScopeLine(site: Pick<SiteRow, "tow_scope" | "tow_excludes">): string {
  return `${site.tow_scope}، ${site.tow_excludes}`;
}
