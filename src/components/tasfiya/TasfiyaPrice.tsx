"use client";

import { usePriceOverrides } from "@/lib/demo/hooks";
import { resolvePrice } from "@/lib/demo/prices";
import type { GradeKey } from "@/lib/data/grades";
import { tasfiyaPriceKey } from "@/lib/data/tasfiya";
import { formatSar } from "@/lib/money";

type Prices = Record<GradeKey, number | null>;

/** أسعار العرض بالجودتين بعد تعديل اللوحة — على الخادم الأساسية من src/data/ */
export function useTasfiyaPrices(slug: string, base: Prices): Prices {
  const overrides = usePriceOverrides();
  return {
    agency: resolvePrice(base.agency, overrides, tasfiyaPriceKey(slug, "agency")),
    first: resolvePrice(base.first, overrides, tasfiyaPriceKey(slug, "first")),
  };
}

/**
 * سعر البطاقة: «من 450 ر.س» لأقل الجودتين، أو «السعر بعد الفحص» إن لم يُحدَّد. شارة
 * «سعر شامل ثابت» تظهر فقط حين يكون السعر محدداً.
 */
export function TasfiyaCardPrice({ slug, base }: { slug: string; base: Prices }) {
  const prices = useTasfiyaPrices(slug, base);
  const set = [prices.agency, prices.first].filter((p): p is number => p !== null);
  if (set.length === 0) {
    return (
      <div className="pkg-price">
        <span className="pkg-amount pkg-amount-pending">السعر بعد الفحص</span>
      </div>
    );
  }
  const min = Math.min(...set);
  return (
    <div className="pkg-price">
      <div className="pkg-price-row">
        <span className="pkg-amount">
          {set.length > 1 && "من "}
          <b className="t-data">{formatSar(min)}</b> ر.س
        </span>{" "}
        <span className="tag tag-outline">سعر شامل ثابت</span>
      </div>
    </div>
  );
}
