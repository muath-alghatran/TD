import "server-only";
import type { KeySetRow } from "@/data/key-sets";
import { readTable } from "@/lib/db/content";
import { generalPrice, pricesFor } from "@/lib/db/prices";
import { defineReader } from "./define";
import { TAGS } from "./tags";

/** الأطقم المنشورة لكل الأجيال، والسعر ومدة الضمان من جدول الأسعار (سعر الطقم العام، فالطقم لجيله أصلاً) */
export const listKeySets = defineReader("listKeySets", [TAGS.keys, TAGS.prices], async (): Promise<KeySetRow[]> => {
  const [sets, prices] = await Promise.all([
    readTable("key_sets", {
      columns: ["id", "generation_id", "key_type", "name", "image_url", "published"],
      filters: [{ column: "published", op: "eq", value: true }],
      order: [{ column: "sort" }, { column: "id" }],
    }),
    pricesFor({ item_type: "key_set", generation_ids: [] }),
  ]);
  return sets.map((k) => {
    const price = generalPrice(prices, "key_set", k.id, null);
    return { ...(k as unknown as Omit<KeySetRow, "price" | "warranty_months">), price: price?.price ?? null, warranty_months: price?.warranty_months ?? null };
  });
});
