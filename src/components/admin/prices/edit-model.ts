/**
 * نموذج تعديل السعر في اللوحة (دوال صافية تُختبر): ما يكتبه القائد في حقول السعر والضمان والتوفر يتحول
 * إلى قيم set_price، ومعه قائمة التغييرات «القديم ← الجديد» التي تعرضها نافذة التأكيد، والقيم السابقة
 * للتراجع. الحقل الذي لم يتغير لا يُرسل.
 */
import { monthsWord } from "@/lib/format";
import { PRICE_MESSAGES, halalasToInput, parseMonthsInput, parseSarInput, type PriceValuesInput } from "@/lib/validation/admin/prices";
import { availabilityText, priceText } from "./format";

export interface PriceCellValues {
  price: number | null;
  warranty_months: number | null;
  available: boolean | null;
}

export interface PriceDraft {
  /** بالريال كما يكتبه القائد */
  price: string;
  /** بالأشهر */
  warranty: string;
  /** «» = يتأكد مع السعر */
  available: "" | "true" | "false";
}

export interface PriceFieldsShown {
  warranty: boolean;
  availability: boolean;
}

export type PriceField = "price" | "warranty_months" | "available";

export interface PriceChange {
  field: PriceField;
  label: string;
  from: string;
  to: string;
}

export type DraftErrors = Partial<Record<"price" | "warranty", string>>;

export type DraftResult =
  | { ok: true; values: PriceValuesInput; previous: PriceValuesInput; changes: PriceChange[] }
  | { ok: false; errors: DraftErrors };

export function draftOf(current: PriceCellValues | null | undefined): PriceDraft {
  return {
    price: halalasToInput(current?.price ?? null),
    warranty: current?.warranty_months != null ? String(current.warranty_months) : "",
    available: current?.available == null ? "" : current.available ? "true" : "false",
  };
}

/** الضمان في سطر التغيير: المدة، أو «حسب جدول الضمان» حين يُترك فارغاً */
function warrantyChangeText(months: number | null): string {
  return months == null ? "حسب جدول الضمان" : monthsWord(months);
}

/**
 * يقرأ الحقول: خطأ بجانب حقله، أو القيم المتغيرة فقط مع سطور «القديم ← الجديد». قائمة تغييرات فارغة =
 * لم يتغير شيء (لا نداء للخادم).
 */
export function readDraft(draft: PriceDraft, current: PriceCellValues, shown: PriceFieldsShown): DraftResult {
  const errors: DraftErrors = {};
  const price = parseSarInput(draft.price);
  if (!price.ok) errors.price = price.reason === "max" ? PRICE_MESSAGES.price_max : PRICE_MESSAGES.price;
  const warranty = shown.warranty ? parseMonthsInput(draft.warranty) : null;
  if (warranty && !warranty.ok) errors.warranty = PRICE_MESSAGES.warranty;
  if (!price.ok || (warranty && !warranty.ok)) return { ok: false, errors };

  const values: PriceValuesInput = {};
  const previous: PriceValuesInput = {};
  const changes: PriceChange[] = [];
  if (price.halalas !== current.price) {
    values.price = price.halalas;
    previous.price = current.price;
    changes.push({ field: "price", label: "السعر", from: priceText(current.price), to: priceText(price.halalas) });
  }
  if (warranty && warranty.ok && warranty.months !== current.warranty_months) {
    values.warranty_months = warranty.months;
    previous.warranty_months = current.warranty_months;
    changes.push({ field: "warranty_months", label: "الضمان", from: warrantyChangeText(current.warranty_months), to: warrantyChangeText(warranty.months) });
  }
  if (shown.availability) {
    const available = draft.available === "" ? null : draft.available === "true";
    if (available !== current.available) {
      values.available = available;
      previous.available = current.available;
      changes.push({ field: "available", label: "التوفر", from: availabilityText(current.available), to: availabilityText(available) });
    }
  }
  return { ok: true, values, previous, changes };
}

/** ملخص ما حُفظ لسطر الإشعار: «900 ر.س»، أو «ضمان 12 شهراً» حين لم يتغير السعر */
export function savedSummary(changes: readonly PriceChange[]): string {
  const price = changes.find((c) => c.field === "price");
  if (price) return price.to;
  return changes.map((c) => `${c.label} ${c.to}`).join("، ");
}
