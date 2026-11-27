import { KEY_FULFILLMENT, KEY_PACKAGE, KEY_TYPES, type KeyFulfillmentRow, type KeyPackageRow, type KeyTypeRow } from "@/data/keys";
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
