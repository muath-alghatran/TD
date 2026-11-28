/**
 * تعديلات الأسعار من اللوحة التجريبية («الأسعار» للمدير فقط). السعر المعروض = الأساسي من
 * src/data/ وفوقه التعديل إن وُجد. المفاتيح من src/lib/data/ (keyPackagePriceKey، tasfiyaPriceKey).
 */
import { DEMO_KEYS, readJson, writeJson } from "./storage";
import type { PriceOverrides } from "./types";

export function readPriceOverrides(): PriceOverrides {
  const value = readJson<PriceOverrides>(DEMO_KEYS.prices, {});
  return value && typeof value === "object" ? value : {};
}

/** يثبّت سعراً بالهللة، أو null يرجّعه للأساسي */
export async function setPrice(key: string, halalas: number | null): Promise<void> {
  const next = { ...readPriceOverrides() };
  if (halalas === null) delete next[key];
  else next[key] = Math.max(0, Math.round(halalas));
  writeJson(DEMO_KEYS.prices, Object.keys(next).length > 0 ? next : null);
}

/** السعر المعروض: التعديل إن وُجد، وإلا الأساسي (وقد يكون null = «السعر بعد الفحص») */
export function resolvePrice(base: number | null, overrides: PriceOverrides, key: string): number | null {
  const override = overrides[key];
  return typeof override === "number" && Number.isFinite(override) ? override : base;
}
