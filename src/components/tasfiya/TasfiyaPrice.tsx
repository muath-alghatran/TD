import type { GradeKey } from "@/lib/data/grades";
import { PRICE_AFTER_CONFIRM } from "@/lib/data/services";
import { formatSar } from "@/lib/money";

type Prices = Record<GradeKey, number | null>;

/**
 * سعر البطاقة من جدول الأسعار الذي يضعه القائد (برومت v3.0 §4.2): «من 450 ر.س» لأقل الجودتين، أو المبلغ
 * إن سُعّرت جودة واحدة، أو النص الموحد «السعر بعد التأكيد» إن لم يُحدَّد. شارة «سعر شامل ثابت» تظهر فقط
 * حين يكون السعر محدداً. يُرسم في الخادم: السعر يصل مع الصفحة ولا يتغير بعد الترطيب.
 */
export function TasfiyaCardPrice({ prices }: { prices: Prices }) {
  const set = Object.values(prices).filter((p): p is number => p !== null);
  if (set.length === 0) {
    return (
      <span className="pkg-price">
        <span className="tag tag-accent pkg-amount-pending">{PRICE_AFTER_CONFIRM}</span>
      </span>
    );
  }
  const min = Math.min(...set);
  return (
    <span className="pkg-price">
      <span className="pkg-amount">
        {set.length > 1 && "من "}
        <b className="t-data">{formatSar(min)}</b> ر.س
      </span>{" "}
      <span className="tag tag-outline">سعر شامل ثابت</span>
    </span>
  );
}
