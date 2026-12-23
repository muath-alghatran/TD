/**
 * مدخلات التقارير (برومت v3.0 §5.10): الفترة من معاملات الرابط، والتقرير المطلوب تصديره. بلا server-only.
 */
import { z } from "zod";

export const REPORT_KEYS = ["orders", "sales", "commitment", "unpriced", "demand", "reviews", "shipping", "vat"] as const;
export type ReportKey = (typeof REPORT_KEYS)[number];

export const REPORT_LABELS: Readonly<Record<ReportKey, string>> = {
  orders: "الطلبات",
  sales: "المبيعات المدفوعة",
  commitment: "الالتزام بوعد الرد",
  unpriced: "القطع بلا سعر",
  demand: "الطلب المفقود",
  reviews: "التقييمات والمطابقة",
  shipping: "الشحن",
  vat: "حد التسجيل الضريبي",
};

export const REPORT_MESSAGES = {
  invalid: "تعذّر التصدير، حدّث الصفحة وجرّب مرة ثانية",
  range: "الفترة غير صحيحة",
} as const;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, REPORT_MESSAGES.range);

export const exportReportSchema = z.object({
  report: z.enum(REPORT_KEYS),
  range: z.enum(["today", "7d", "30d", "month", "90d"]).nullish(),
  from: date.nullish(),
  to: date.nullish(),
});
export type ExportReportInput = z.infer<typeof exportReportSchema>;

/** معاملات الصفحة الواردة من الرابط (نص أو مصفوفة) ← الأول نصاً */
export function paramText(value: string | string[] | undefined): string | null {
  const v = Array.isArray(value) ? value[0] : value;
  return typeof v === "string" && v.trim() !== "" ? v.trim().slice(0, 40) : null;
}
