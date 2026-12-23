/**
 * السعر كما يراه العميل في مسارات الطلب (برومت v3.0 القسم 4.2): سعر الجيل المخصص، ثم العام، ثم «السعر
 * بعد التأكيد»، وقبل اختيار السيارة «اختر سيارتك لعرض السعر». الاختيار نفسه من src/lib/domain/pricing.ts
 * (resolvePublicPrice)، وهذا الملف صياغة المبالغ بأرقام لاتينية وملخص شغل اليد في الحجز. آمن للمتصفح.
 *
 * السعر الذي يدخله القائد نهائي للعميل (القرار 14): في وضع «مسجّل» يُكتب معه «شامل الضريبة»، وبعد سريان
 * إلغاء التسجيل بلا أي ذكر للضريبة.
 */
import { resolvePublicPrice, type PublicPrice } from "@/lib/db/prices/resolve";
import { CHOOSE_VEHICLE_TEXT, PRICE_PENDING_TEXT } from "@/lib/domain/pricing";
import type { Instant } from "@/lib/domain/types";
import { effectiveVatMode, type VatSettings } from "@/lib/domain/vat";
import { formatSar } from "@/lib/money";

export { CHOOSE_VEHICLE_TEXT, PRICE_PENDING_TEXT };

/** «150 ر.س» أو «1,250.50 ر.س» من الهللات */
export function sarText(halalas: number): string {
  return `${formatSar(halalas)} ر.س`;
}

/** المبلغ، أو «السعر بعد التأكيد» */
export function priceOrPending(price: number | null | undefined): string {
  return price === null || price === undefined ? PRICE_PENDING_TEXT : sarText(price);
}

/** «شامل الضريبة» ما دام التسجيل الضريبي سارياً لحظة العرض، وإلا null (القرار 14) */
export function vatNote(vat: VatSettings | null | undefined, at: Instant): string | null {
  return effectiveVatMode(at, vat) === "registered" ? "شامل الضريبة" : null;
}

/**
 * «شامل الضريبة» لحظة توليد الصفحة في الخادم. الصفحة الثابتة تُعاد توليدها مع تغيّر الإعدادات وكل دقيقة
 * عند الطلب، فيسقط النص من أول توليد بعد تاريخ سريان الإلغاء.
 */
export function vatNoteNow(vat: VatSettings | null | undefined): string | null {
  return vatNote(vat, Date.now());
}

/** خدمة في الحجز كما يختارها العميل: slug الخدمة، أو null لـ«أخرى» */
export interface LaborService {
  service_slug: string | null;
  label: string;
}

export interface LaborLine {
  key: string;
  label: string;
  /** بالهللة، أو null: «أخرى» تُحدَّد بعد الفحص، وغيرها «السعر بعد التأكيد» */
  price: number | null;
  other: boolean;
}

/** «أخرى» بلا خدمة محددة: سعرها بعد الفحص */
export const OTHER_LABOR_TEXT = "بعد الفحص";

/** شغل اليد لكل خدمة مختارة بسيارة العميل: سعر جيلها، ثم العام، ثم null */
export function laborLines(services: readonly LaborService[], rows: readonly PublicPrice[], generationId: string | null): LaborLine[] {
  return services.map((s) => {
    if (s.service_slug === null) return { key: "other", label: s.label, price: null, other: true };
    const resolved = resolvePublicPrice(rows, { item_type: "labor", item_ref: s.service_slug, grade: null, generation_id: generationId });
    return { key: s.service_slug, label: s.label, price: resolved.price, other: false };
  });
}

/** سطر كل خدمة: المبلغ، أو «بعد الفحص» لـ«أخرى»، أو «السعر بعد التأكيد» */
export function laborLineText(line: LaborLine): string {
  if (line.price !== null) return sarText(line.price);
  return line.other ? OTHER_LABOR_TEXT : PRICE_PENDING_TEXT;
}

export type LaborSummaryState = "empty" | "choose_vehicle" | "priced" | "partial" | "pending";

export interface LaborSummary {
  state: LaborSummaryState;
  /** ما يُكتب في صف «شغل اليد» من الملخص */
  text: string;
  /** مجموع المسعّر من الخدمات (بالهللة)، أو null بلا مسعّر */
  total: number | null;
}

/**
 * صف «شغل اليد» في ملخص الحجز: قبل الخدمة «—»، وقبل السيارة «اختر سيارتك لعرض السعر»، ثم المجموع إن
 * سُعّرت كل الخدمات، أو المسعّر «والباقي بعد التأكيد»، أو «السعر بعد التأكيد».
 */
export function laborSummary(lines: readonly LaborLine[], hasVehicle: boolean): LaborSummary {
  if (lines.length === 0) return { state: "empty", text: "—", total: null };
  if (!hasVehicle) return { state: "choose_vehicle", text: CHOOSE_VEHICLE_TEXT, total: null };
  const priced = lines.filter((l) => l.price !== null);
  if (priced.length === 0) return { state: "pending", text: PRICE_PENDING_TEXT, total: null };
  const total = priced.reduce((sum, l) => sum + (l.price ?? 0), 0);
  if (priced.length === lines.length) return { state: "priced", text: sarText(total), total };
  return { state: "partial", text: `${sarText(total)}، والباقي بعد التأكيد`, total };
}

/**
 * سطر السعر تحت عنوان «الخدمة» في الحجز: بلا أسعار في جدول القائد «السعر بعد التأكيد» كما كان، ومعها
 * «اختر سيارتك لعرض السعر» قبل السيارة، ثم شغل اليد للخدمات المختارة بسيارة العميل.
 */
export function laborPriceLine(summary: LaborSummary, options: { hasPrices: boolean; hasVehicle: boolean }): string {
  if (!options.hasPrices) return PRICE_PENDING_TEXT;
  if (!options.hasVehicle) return CHOOSE_VEHICLE_TEXT;
  if (summary.state === "empty") return "اختر الخدمة ويظهر سعر شغل اليد لسيارتك";
  return `شغل اليد: ${summary.text}`;
}
