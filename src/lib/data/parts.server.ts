import "server-only";
import type { DiagramZoneRow } from "@/data/diagram-zones";
import type { GradeKey } from "@/data/grades";
import type { PartCategoryRow } from "@/data/part-categories";
import type { PartOfferRow } from "@/data/part-offers";
import type { PartSystemRow } from "@/data/part-systems";
import type { PartTypeRow } from "@/data/part-types";
import type { SearchAliasRow } from "@/data/search-aliases";
import { readTable } from "@/lib/db/content";
import { eq, type SelectSpec } from "@/lib/db/exec/types";
import { generalPrice, pricesFor } from "@/lib/db/prices";
import type { PartTypesRow } from "@/lib/db/types";
import { defineReader } from "./define";
import type { PartsCatalog } from "./parts";
import { TAGS } from "./tags";

/** أعمدة PartTypeRow في src/data/part-types.ts (بلا أعمدة الشحن) */
export const PART_TYPE_COLUMNS = [
  "key",
  "category_key",
  "system",
  "name",
  "synonyms",
  "common",
  "zone_id",
  "near_zone_id",
  "glyph",
  "image_url",
  "published",
  "scope_note",
  "sort",
] as const satisfies readonly (keyof PartTypeRow)[];

const TYPE_ORDER = [{ column: "category_key" }, { column: "sort" }, { column: "key" }] as const;

async function readPartTypes(spec: Pick<SelectSpec<PartTypesRow>, "filters" | "limit"> = {}): Promise<PartTypeRow[]> {
  return (await readTable("part_types", { ...spec, columns: PART_TYPE_COLUMNS, order: TYPE_ORDER })) as unknown as PartTypeRow[];
}

async function buildCatalog(): Promise<PartsCatalog> {
  const [systems, allCategories, allTypes, searchAliases, terms] = await Promise.all([
    readTable("part_systems", { columns: ["key", "name", "hint", "icon", "sort"], order: [{ column: "sort" }, { column: "key" }] }),
    readTable("part_categories", { columns: ["key", "system", "name", "published", "sort"], order: [{ column: "sort" }, { column: "key" }] }),
    readPartTypes(),
    readTable("search_aliases", { columns: ["term", "target_kind", "target", "label", "hint", "hidden", "sort"], order: [{ column: "sort" }, { column: "term" }] }),
    readTable("out_of_scope_terms", { columns: ["term"], order: [{ column: "sort" }, { column: "term" }] }),
  ]);
  const categories = (allCategories as unknown as PartCategoryRow[]).filter((c) => c.published);
  const order = new Map(categories.map((c, i) => [c.key, i]));
  const types = allTypes
    .filter((t) => t.published && order.has(t.category_key))
    .sort((a, b) => order.get(a.category_key)! - order.get(b.category_key)! || a.sort - b.sort);
  const hidden = allTypes.filter((t) => !t.published).flatMap((t) => [t.name, ...t.synonyms]);
  return {
    systems: systems as unknown as PartSystemRow[],
    categories,
    types,
    outOfScopeTerms: [...new Set([...terms.map((t) => t.term), ...hidden])],
    searchAliases: searchAliases as unknown as SearchAliasRow[],
  };
}

/** أنظمة المتجر الأربعة وفئاتها وقطعها المنشورة، وكلمات خارج النطاق — بترتيب العرض */
export const getPartsCatalog = defineReader("getPartsCatalog", TAGS.content, buildCatalog);

/** نوع قطعة منشور بمفتاحه، أو null */
export const getPartType = defineReader("getPartType", TAGS.content, async (key: string): Promise<PartTypeRow | null> => {
  const [row] = await readPartTypes({ filters: [eq("key", key), eq("published", true)], limit: 1 });
  return row ?? null;
});

/** نقاط مخطط السيارة العشر بترتيبها */
export const listDiagramZones = defineReader("listDiagramZones", TAGS.content, async (): Promise<DiagramZoneRow[]> =>
  (await readTable("diagram_zones", { columns: ["id", "n", "layer", "name", "parts", "booking_service"], order: [{ column: "n" }] })) as unknown as DiagramZoneRow[],
);

/** كل الأنواع بما فيها غير المنشور — للتقرير ولوحة التحكم */
export const listAllPartTypes = defineReader("listAllPartTypes", TAGS.content, () => readPartTypes());

/**
 * عروض القطع المنشورة بالجودتين: السعر العام والضمان والتوفر من جدول الأسعار، وما لا صف له «السعر بعد
 * التأكيد» ومتوفر بالطلب (كما في src/data/part-offers.ts). سعر الجيل في pricesFor وresolvePublicPrice.
 */
export const listPartOffers = defineReader("listPartOffers", [TAGS.content, TAGS.prices], async (): Promise<PartOfferRow[]> => {
  const [types, grades, prices] = await Promise.all([
    readPartTypes({ filters: [eq("published", true)] }),
    readTable("grades", { columns: ["key"], order: [{ column: "sort" }, { column: "key" }] }),
    pricesFor({ item_type: "part", generation_ids: [] }),
  ]);
  return types.flatMap((t) =>
    grades.map((g) => {
      const row = generalPrice(prices, "part", t.key, g.key);
      return {
        part_key: t.key,
        grade: g.key as GradeKey,
        price: row?.price ?? null,
        warranty_months: row?.warranty_months ?? null,
        available: row ? row.available : true,
      };
    }),
  );
});
