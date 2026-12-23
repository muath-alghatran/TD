import "server-only";
import type { GradeKey } from "@/data/grades";
import { TASFIYA_INCLUDES_LINE, TASFIYA_LABOR, TASFIYA_OFFERS, type TasfiyaOfferRow, type TasfiyaPartRow, type TasfiyaStepRow } from "@/data/tasfiya-offers";
import type { BodyType } from "@/data/vehicles";
import { readTable } from "@/lib/db/content";
import { eq, inList, type Filter } from "@/lib/db/exec/types";
import { generalPrice, pricesFor } from "@/lib/db/prices";
import { defineReader } from "./define";
import type { TasfiyaContent, TasfiyaOffer } from "./tasfiya";
import { TAGS } from "./tags";

const OFFER_COLUMNS = ["slug", "title", "vehicle_slug", "year_from", "year_to", "published", "sort"] as const;

/** العروض المنشورة بالموديل ونوع الهيكل، والسعر لكل جودة من جدول الأسعار (العام) */
async function readOffers(extra: Filter[], limit?: number): Promise<TasfiyaOffer[]> {
  const offers = await readTable("tasfiya_offers", {
    columns: OFFER_COLUMNS,
    filters: [eq("published", true), ...extra],
    order: [{ column: "sort" }, { column: "slug" }],
    ...(limit === undefined ? {} : { limit }),
  });
  if (offers.length === 0) return [];
  const slugs = [...new Set(offers.map((o) => o.vehicle_slug))];
  const [vehicles, grades, prices] = await Promise.all([
    readTable("vehicles", { columns: ["slug", "brand_ar", "model_ar", "body"], filters: [inList("slug", slugs)] }),
    readTable("grades", { columns: ["key"], order: [{ column: "sort" }, { column: "key" }] }),
    pricesFor({ item_type: "tasfiya", item_refs: offers.map((o) => o.slug), generation_ids: [] }),
  ]);
  return offers.map((o) => {
    const v = vehicles.find((row) => row.slug === o.vehicle_slug);
    const offerPrices = Object.fromEntries(grades.map((g) => [g.key, generalPrice(prices, "tasfiya", o.slug, g.key)?.price ?? null])) as Record<GradeKey, number | null>;
    return {
      ...(o as unknown as Omit<TasfiyaOfferRow, "prices">),
      prices: offerPrices,
      model_ar: v?.model_ar ?? "",
      brand_ar: v?.brand_ar ?? "",
      body: (v?.body ?? "sedan-mid") as BodyType,
    };
  });
}

/** العروض المنشورة بترتيبها، ومعها الموديل ونوع الهيكل للرسمة البديلة */
export const listTasfiyaOffers = defineReader("listTasfiyaOffers", [TAGS.offers, TAGS.prices], () => readOffers([]));

export const getTasfiyaOffer = defineReader("getTasfiyaOffer", [TAGS.offers, TAGS.prices], async (slug: string): Promise<TasfiyaOffer | null> => {
  const [offer] = await readOffers([eq("slug", slug)], 1);
  return offer ?? null;
});

/** كل روابط العروض (حتى غير المنشورة) — لتوليد الصفحات الثابتة، متزامنة من البذرة */
export function allTasfiyaSlugs(): string[] {
  return TASFIYA_OFFERS.map((o) => o.slug);
}

/** القطع الجديدة وشغل اليد و«كيف تتم» — مشتركة بين العروض */
export const getTasfiyaContent = defineReader("getTasfiyaContent", TAGS.offers, async (): Promise<TasfiyaContent> => {
  const [parts, steps] = await Promise.all([
    readTable("tasfiya_parts", { columns: ["key", "name", "note", "category_key"], order: [{ column: "sort" }, { column: "key" }] }),
    readTable("tasfiya_steps", { columns: ["n", "text"], order: [{ column: "n" }] }),
  ]);
  return {
    includesLine: TASFIYA_INCLUDES_LINE,
    parts: parts as unknown as TasfiyaPartRow[],
    labor: [...TASFIYA_LABOR],
    steps: steps as unknown as TasfiyaStepRow[],
  };
});
