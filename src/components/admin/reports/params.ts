import { paramText } from "@/lib/validation/admin/reports";
import { resolveRange, type ReportRange } from "./model";

type Search = Record<string, string | string[] | undefined>;

/** الفترة من معاملات صفحة التقرير (range أو from وto)، والافتراضي آخر 30 يوماً */
export async function rangeFromSearch(searchParams: Promise<Search>, now: Date = new Date()): Promise<ReportRange> {
  const sp = await searchParams;
  return resolveRange({ range: paramText(sp.range), from: paramText(sp.from), to: paramText(sp.to) }, now);
}

/** «1,250.50 ر.س» من الهللات */
export function sarLabel(halalas: number): string {
  const sar = halalas / 100;
  const text = Number.isInteger(sar) ? sar.toLocaleString("en-US") : sar.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${text} ر.س`;
}

/** محور الرسم: «12.5K» لأعداد كبيرة، بالريال */
export function sarShort(halalas: number): string {
  const sar = Math.round(halalas / 100);
  return Math.abs(sar) >= 1000 ? `${(sar / 1000).toFixed(sar % 1000 === 0 ? 0 : 1)}K` : String(sar);
}
