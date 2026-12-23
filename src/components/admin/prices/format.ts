/**
 * نصوص شاشات الأسعار (برومت v3.0 §5.4): السعر بالريال من الهللات، والضمان والتوفر والهامش، وأسماء حقول
 * السجل ومصادره ونطاقات التسعير. دوال صافية تعمل في الخادم والمتصفح، بأرقام لاتينية.
 */
import { AVAILABILITY_LINES } from "@/data/part-offers";
import type { PriceHistoryRow, PriceItemType, PriceScope, RequestKind } from "@/lib/db/types";
import { monthsWord } from "@/lib/format";
import { formatSar } from "@/lib/money";

export const NO_PRICE_TEXT = "بلا سعر";

/** «850 ر.س»، أو «بلا سعر» */
export function priceText(halalas: number | null | undefined): string {
  return halalas == null ? NO_PRICE_TEXT : `${formatSar(halalas)} ر.س`;
}

/** «6 أشهر»، أو «غير محددة» */
export function monthsText(months: number | null | undefined): string {
  return months == null ? "غير محددة" : monthsWord(months);
}

/**
 * سطر الضمان تحت السعر: مدة الصف نفسه، أو مدة جدول الضمان لفئة القطعة، أو لا شيء إن لم تتحدد.
 * «ضمان 6 أشهر» · «ضمان الجدول 12 شهراً»
 */
export function warrantyLine(months: number | null | undefined, fallback?: number | null): string | null {
  if (months != null) return `ضمان ${monthsWord(months)}`;
  if (fallback != null) return `ضمان الجدول ${monthsWord(fallback)}`;
  return null;
}

/** التوفر كما يراه العميل في صفحة القطعة (AVAILABILITY_LINES) */
export function availabilityText(available: boolean | null | undefined): string {
  if (available == null) return AVAILABILITY_LINES.unknown;
  return available ? AVAILABILITY_LINES.yes : AVAILABILITY_LINES.no;
}

/** «38%»، بكسر واحد حين يلزم */
export function percentText(percent: number | null | undefined): string {
  if (percent == null || !Number.isFinite(percent)) return "—";
  const rounded = Math.round(percent * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
}

export const PRICE_TYPE_LABELS: Readonly<Record<PriceItemType, string>> = {
  part: "قطعة",
  labor: "شغل اليد",
  key_set: "طقم مفاتيح",
  tasfiya: "عرض تصفية",
  tow: "السطحة",
};

export const HISTORY_FIELD_LABELS: Readonly<Record<PriceHistoryRow["field"], string>> = {
  price: "السعر",
  warranty_months: "الضمان",
  available: "التوفر",
  cost: "التكلفة",
};

export const HISTORY_SOURCE_LABELS: Readonly<Record<PriceHistoryRow["source"], string>> = {
  manual: "تعديل من اللوحة",
  excel: "استيراد Excel",
  price_request: "طلب تسعير",
};

/** قيمة حقل في السجل نصاً: السعر والتكلفة بالريال، والضمان بالأشهر، والتوفر بنصه */
export function historyValueText(field: PriceHistoryRow["field"], value: number | boolean | null): string {
  if (field === "available") return typeof value === "boolean" ? availabilityText(value) : "غير محدد";
  if (typeof value !== "number") return field === "warranty_months" ? "غير محددة" : field === "cost" ? "بلا تكلفة" : NO_PRICE_TEXT;
  return field === "warranty_months" ? monthsWord(value) : `${formatSar(value)} ر.س`;
}

export const SCOPE_LABELS: Readonly<Record<PriceScope, string>> = {
  generation: "لهذه السيارة",
  general: "عام",
  request: "لهذا الطلب فقط",
};

export const REQUEST_KIND_LABELS: Readonly<Record<RequestKind, string>> = {
  booking: "حجز",
  keys: "مفاتيح",
  part: "قطع",
  tasfiya: "تصفية",
  tow: "سطحة",
};

export const KEY_TYPE_LABELS: Readonly<Record<"smart" | "remote", string>> = {
  smart: "بصمة",
  remote: "عادي",
};

export const TOW_SCOPE_LABELS: Readonly<Record<"inside" | "outside", (city: string) => string>> = {
  inside: (city) => `داخل ${city}`,
  outside: (city) => `خارج ${city}`,
};

/** مدى الشريحة بالكيلومتر: «0 إلى 10 كم»، «فوق 50 كم» */
export function kmRangeText(from: number, to: number | null): string {
  if (to === null) return from === 0 ? "كل المسافات" : `فوق ${from} كم`;
  return `${from} إلى ${to} كم`;
}
