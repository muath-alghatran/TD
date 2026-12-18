/**
 * عروض التصفية: الأنواع والدوال الصافية (آمنة لمكوّنات العميل). القراءة في tasfiya.server.ts.
 */
import type { GradeKey } from "@/data/grades";
import type { TasfiyaOfferRow, TasfiyaPartRow, TasfiyaStepRow } from "@/data/tasfiya-offers";
import type { BodyType } from "@/data/vehicles";

export type { TasfiyaOfferRow, TasfiyaPartRow, TasfiyaStepRow } from "@/data/tasfiya-offers";

/** مفتاح سعر العرض لكل جودة في تعديلات اللوحة التجريبية */
export function tasfiyaPriceKey(slug: string, grade: GradeKey): string {
  return `tasfiya:${slug}:${grade}`;
}

export interface TasfiyaOffer extends TasfiyaOfferRow {
  /** اسم الموديل من جدول السيارات — «أكورد» */
  model_ar: string;
  brand_ar: string;
  body: BodyType;
}

export interface TasfiyaContent {
  includesLine: string;
  parts: TasfiyaPartRow[];
  labor: string[];
  steps: TasfiyaStepRow[];
}
