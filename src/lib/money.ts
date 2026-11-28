/**
 * المبالغ في البيانات والمخزن بالهللة (أعداد صحيحة)، وتُعرض بالريال بأرقام لاتينية:
 * 70000 ← «700» · 12550 ← «125.50».
 */
export function halalasToSar(halalas: number): number {
  return halalas / 100;
}

export function sarToHalalas(sar: number): number {
  return Math.round(sar * 100);
}

/** «700» أو «1,250.50» — بلا «ر.س»، والشاشة تضيف الوحدة بمسافة */
export function formatSar(halalas: number): string {
  const sar = halalasToSar(halalas);
  return Number.isInteger(sar)
    ? sar.toLocaleString("en-US")
    : sar.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
