import type { GradeKey } from "@/data/grades";
import {
  TASFIYA_INCLUDES_LINE,
  TASFIYA_LABOR,
  TASFIYA_OFFERS,
  TASFIYA_PARTS,
  TASFIYA_STEPS,
  type TasfiyaOfferRow,
  type TasfiyaPartRow,
  type TasfiyaStepRow,
} from "@/data/tasfiya-offers";
import { VEHICLES, type BodyType } from "@/data/vehicles";
import { defineReader } from "./define";
import { TAGS } from "./tags";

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

function withVehicle(offer: TasfiyaOfferRow): TasfiyaOffer {
  const v = VEHICLES.find((row) => row.slug === offer.vehicle_slug);
  return { ...offer, model_ar: v?.model_ar ?? "", brand_ar: v?.brand_ar ?? "", body: v?.body ?? "sedan-mid" };
}

/** العروض المنشورة بترتيبها، ومعها الموديل ونوع الهيكل للرسمة البديلة */
export const listTasfiyaOffers = defineReader("listTasfiyaOffers", [TAGS.offers, TAGS.prices], (): TasfiyaOffer[] =>
  TASFIYA_OFFERS.filter((o) => o.published)
    .sort((a, b) => a.sort - b.sort)
    .map(withVehicle),
);

export const getTasfiyaOffer = defineReader("getTasfiyaOffer", [TAGS.offers, TAGS.prices], (slug: string): TasfiyaOffer | null => {
  const offer = TASFIYA_OFFERS.find((o) => o.slug === slug && o.published);
  return offer ? withVehicle(offer) : null;
});

/** كل روابط العروض (حتى غير المنشورة) — لتوليد الصفحات الثابتة */
export function allTasfiyaSlugs(): string[] {
  return TASFIYA_OFFERS.map((o) => o.slug);
}

/** القطع الجديدة وشغل اليد و«كيف تتم» — مشتركة بين العروض */
export const getTasfiyaContent = defineReader("getTasfiyaContent", TAGS.offers, (): TasfiyaContent => ({
  includesLine: TASFIYA_INCLUDES_LINE,
  parts: [...TASFIYA_PARTS],
  labor: [...TASFIYA_LABOR],
  steps: [...TASFIYA_STEPS],
}));
