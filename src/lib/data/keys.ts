import { KEY_FULFILLMENT, KEY_PACKAGE, KEY_TYPES, type KeyFulfillmentRow, type KeyPackageRow, type KeyTypeRow } from "@/data/keys";
import { KEY_SETS, type KeySetRow } from "@/data/key-sets";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { KeyFulfillmentRow, KeyPackageRow, KeyTypeRow } from "@/data/keys";

/** مفتاح السعر في تعديلات اللوحة التجريبية (src/lib/demo/prices.ts) */
export function keyPackagePriceKey(slug: string): string {
  return `keys:${slug}`;
}

/** باقة المفاتيح بسعرها الأساسي بالهللة */
export const getKeyPackage = defineReader("getKeyPackage", [TAGS.keys, TAGS.prices], (): KeyPackageRow => KEY_PACKAGE);

export const listKeyTypes = defineReader("listKeyTypes", TAGS.keys, (): KeyTypeRow[] => [...KEY_TYPES]);

export const listKeyFulfillment = defineReader("listKeyFulfillment", [TAGS.keys, TAGS.prices], (): KeyFulfillmentRow[] => [
  ...KEY_FULFILLMENT,
]);

/* — أطقم المفاتيح لكل جيل (برومت v2.0، القسم 6) — */

export type { KeySetRow, KeySetType } from "@/data/key-sets";
export { KEY_SET_FULFILLMENT, KEY_SET_LINE, KEY_SET_NAMES, KEY_SET_UNKNOWN } from "@/data/key-sets";

/** الأطقم المنشورة لكل الأجيال */
export const listKeySets = defineReader("listKeySets", [TAGS.keys, TAGS.prices], (): KeySetRow[] => KEY_SETS.filter((k) => k.published));

/** أطقم جيل واحد: البصمة ثم العادي. قائمة فارغة = «نحدد طقم سيارتك ونأكده لك» */
export function keySetsOf<T extends Pick<KeySetRow, "generation_id">>(sets: readonly T[], generationId: string | null | undefined): T[] {
  if (!generationId) return [];
  return sets.filter((k) => k.generation_id === generationId);
}
