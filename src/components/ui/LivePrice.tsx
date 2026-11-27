"use client";

import { usePrice } from "@/lib/demo/hooks";
import { formatSar } from "@/lib/money";

/**
 * السعر المعروض بالهللة: الأساسي من src/data/ على الخادم، وفوقه تعديل اللوحة التجريبية بعد
 * التحميل (بلا عدم تطابق). null = النص البديل، مثل «السعر بعد الفحص».
 */
export function LivePrice({
  priceKey,
  base,
  empty = "السعر بعد الفحص",
  className,
}: {
  priceKey: string;
  base: number | null;
  empty?: string;
  className?: string;
}) {
  const price = usePrice(priceKey, base);
  if (price === null) return <span className={className}>{empty}</span>;
  return (
    <span className={className}>
      <b className="t-data">{formatSar(price)}</b> ر.س
    </span>
  );
}

/** يظهر محتواه فقط حين يكون للسعر قيمة — لشارة «سعر شامل ثابت» */
export function WhenPriced({ priceKey, base, children }: { priceKey: string; base: number | null; children: React.ReactNode }) {
  const price = usePrice(priceKey, base);
  return price === null ? null : <>{children}</>;
}
