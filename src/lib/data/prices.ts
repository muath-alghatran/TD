import "server-only";
import { pricesFor, type PricesQuery, type PublicPrice } from "@/lib/db/prices";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { PricesQuery, PublicPrice, ResolvedPublicPrice, WarrantyLookup } from "@/lib/db/prices";

/**
 * صفوف الأسعار العامة (بلا تكلفة) لنوع ومراجع وأجيال — الصفحة الثابتة تمررها للمكوّن، والمكوّن يختار
 * بسيارة العميل resolvePublicPrice من src/lib/db/prices/resolve.ts (آمن للعميل). مع إطفاء «إظهار الأسعار»
 * لا صفوف، فيبقى «السعر بعد التأكيد».
 */
export const listPrices = defineReader("listPrices", TAGS.prices, (query: PricesQuery): Promise<PublicPrice[]> => pricesFor(query));
