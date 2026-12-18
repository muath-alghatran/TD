import "server-only";
/**
 * الأسعار العامة للموقع (القراءة فقط — الكتابة بدوال القائد في القاعدة): صفوف prices بلا تكلفة، موسومة
 * prices، وتحترم «إظهار الأسعار» (show_prices): مع إطفائه لا صفوف، كما تفعل RLS للزائر في القاعدة.
 * والاختيار بسيارة العميل resolvePublicPrice (resolve.ts) فوق src/lib/domain/pricing.ts.
 */
import { readPublicSettings, readTable } from "../content";
import { eq, inList, type Filter } from "../exec/types";
import type { PriceItemType } from "../types";
import type { PublicPrice } from "./resolve";

export { generalPrice, resolvePublicPrice, type PublicPrice, type ResolvedPublicPrice, type WarrantyLookup } from "./resolve";

export interface PricesQuery {
  item_type: PriceItemType;
  /** المراجع (part_key أو slug أو id الطقم)، وبلاها كل مراجع النوع */
  item_refs?: readonly string[];
  /** الأجيال المطلوبة مع السعر العام، وبلاها كل الأجيال، و[] للسعر العام وحده */
  generation_ids?: readonly string[];
}

const PRICE_COLUMNS = ["item_type", "item_ref", "grade", "generation_id", "price", "warranty_months", "available"] as const;

export async function pricesFor(query: PricesQuery): Promise<PublicPrice[]> {
  if (query.item_refs && query.item_refs.length === 0) return [];
  const settings = await readPublicSettings();
  if (!settings.show_prices) return [];
  const filters: Filter[] = [eq("item_type", query.item_type)];
  if (query.item_refs) filters.push(inList("item_ref", [...new Set(query.item_refs)]));
  if (query.generation_ids && query.generation_ids.length === 0) filters.push(eq("generation_id", null));
  const rows = (await readTable("prices", {
    columns: PRICE_COLUMNS,
    filters,
    order: [{ column: "item_ref" }, { column: "grade" }, { column: "generation_id", nullsFirst: true }],
  })) as PublicPrice[];
  const wanted = query.generation_ids && query.generation_ids.length > 0 ? new Set(query.generation_ids) : null;
  return wanted ? rows.filter((r) => r.generation_id === null || wanted.has(r.generation_id)) : rows;
}
