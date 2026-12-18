/**
 * ضريبة القيمة المضافة ونوع الفاتورة (برومت v3.0: القرار 14، والقسم 5.8، والملحق أ 5.5).
 * - وضعان: «مسجّل» (فاتورة ضريبية مبسطة برمز QR لهيئة الزكاة) حتى تاريخ سريان الإلغاء، ثم «غير مسجّل»
 *   (فاتورة مبيعات بلا ضريبة ولا رقم ضريبي) تلقائياً من ذلك التاريخ.
 * - السعر الذي يدخله القائد نهائي للعميل في الوضعين، وفي «مسجّل» تُحسب الضريبة من داخله (15/115).
 * - الفاتورة الصادرة لا تتغير، والإشعار الدائن يأخذ نوع فاتورته الأصلية. لا ربط مع منصة «فاتورة».
 */
import { maskPhone } from "./address";
import type { Instant } from "./types";
import { riyadhDayStart, toMs } from "./working-hours";

export type VatMode = "registered" | "unregistered";
export type InvoiceType = "simplified_tax" | "sales";

/** الإعداد vat */
export interface VatSettings {
  mode: VatMode;
  /** الرقم الضريبي: 15 رقماً يبدأ وينتهي بـ3 */
  vat_number: string | null;
  /** تاريخ سريان إلغاء التسجيل «YYYY-MM-DD» بتوقيت الرياض، أو null حتى يصدر قرار الهيئة */
  deregistration_effective_date: string | null;
}

/** في التجربة «غير مسجّل» (القرار 14) */
export const DEFAULT_VAT_SETTINGS: VatSettings = { mode: "unregistered", vat_number: null, deregistration_effective_date: null };

export const VAT_RATE = 0.15;

export const INVOICE_TYPE_LABELS: Readonly<Record<InvoiceType, string>> = {
  simplified_tax: "فاتورة ضريبية مبسطة",
  sales: "فاتورة مبيعات",
};
export const CREDIT_NOTE_LABEL = "إشعار دائن";
/** علامة فاتورة بيئة التجربة */
export const TRIAL_INVOICE_MARK = "تجربة";

/** الوضع الفعلي لحظة الإصدار: من تاريخ السريان «غير مسجّل» مهما كان الوضع المحفوظ */
export function effectiveVatMode(at: Instant, vat: VatSettings | null | undefined): VatMode {
  const v = vat ?? DEFAULT_VAT_SETTINGS;
  if (v.deregistration_effective_date && toMs(at) >= riyadhDayStart(v.deregistration_effective_date).getTime()) return "unregistered";
  return v.mode === "registered" ? "registered" : "unregistered";
}

/** نوع الفاتورة الجديدة لحظة إصدارها */
export function invoiceType(at: Instant, vat: VatSettings | null | undefined): InvoiceType {
  return effectiveVatMode(at, vat) === "registered" ? "simplified_tax" : "sales";
}

/** الإشعار الدائن يأخذ نوع فاتورته الأصلية */
export function creditNoteType(originalType: InvoiceType): InvoiceType {
  return originalType;
}

/** الضريبة من داخل السعر الشامل: المبلغ × 15/115، مقربة لأقرب هللة (النصف للأعلى) بأعداد صحيحة */
export function vatFromInclusive(amount: number, rate: number = VAT_RATE): number {
  if (!Number.isFinite(amount) || amount === 0 || !(rate > 0)) return 0;
  const bp = Math.round(rate * 10_000);
  const den = 10_000 + bp;
  const a = Math.abs(Math.round(amount));
  const vat = Math.floor((2 * a * bp + den) / (2 * den));
  return amount < 0 ? -vat : vat;
}

export function isValidVatNumber(value: string | null | undefined): boolean {
  return typeof value === "string" && /^3\d{13}3$/.test(value);
}

export type VatSettingsProblem = "missing_vat_number" | "invalid_vat_number" | "invalid_effective_date";

/** ما يمنع حفظ الإعداد: «مسجّل» بلا رقم ضريبي صالح، أو تاريخ سريان غير صالح */
export function vatSettingsProblems(vat: VatSettings): VatSettingsProblem[] {
  const problems: VatSettingsProblem[] = [];
  if (vat.mode === "registered" && !vat.vat_number) problems.push("missing_vat_number");
  else if (vat.vat_number && !isValidVatNumber(vat.vat_number)) problems.push("invalid_vat_number");
  if (vat.deregistration_effective_date) {
    try {
      riyadhDayStart(vat.deregistration_effective_date);
    } catch {
      problems.push("invalid_effective_date");
    }
  }
  return problems;
}

export interface InvoiceLineInput {
  unit_price: number | null;
  quantity: number;
}

export interface InvoiceAmountsInput {
  lines: readonly InvoiceLineInput[];
  shipping_fee?: number | null;
  discount_amount?: number | null;
}

export interface InvoiceAmounts {
  /** مجموع البنود (السعر النهائي × الكمية) */
  items_total: number;
  shipping_fee: number;
  discount: number;
  /** المبلغ النهائي للعميل — هو نفسه في الوضعين */
  total: number;
  /** من داخل الإجمالي في «فاتورة ضريبية مبسطة»، وصفر في «فاتورة مبيعات» */
  vat_amount: number;
  /** الإجمالي بلا الضريبة */
  net_total: number;
}

/** مبالغ الفاتورة من بنود الطلب لا من جدول الأسعار. الضريبة تُحسب مرة واحدة على الإجمالي */
export function invoiceAmounts(input: InvoiceAmountsInput, type: InvoiceType, rate: number = VAT_RATE): InvoiceAmounts {
  let items = 0;
  for (const line of input.lines) {
    if (line.unit_price === null || !Number.isFinite(line.unit_price)) throw new RangeError("بند بلا سعر لا يدخل الفاتورة");
    items += line.unit_price * Math.max(0, Math.floor(line.quantity));
  }
  const shipping = Math.max(0, input.shipping_fee ?? 0);
  const discount = Math.min(items + shipping, Math.max(0, input.discount_amount ?? 0));
  const total = items + shipping - discount;
  const vat = type === "simplified_tax" ? vatFromInclusive(total, rate) : 0;
  return { items_total: items, shipping_fee: shipping, discount, total, vat_amount: vat, net_total: total - vat };
}

export interface InvoiceCenter {
  /** الاسم التجاري الرسمي */
  legal_name: string;
  unified_number: string;
  /** عنوان المركز للفاتورة من الإعدادات، فارغ حتى يعبّيه المالك */
  invoice_address?: string | null;
}

/** invoices.seller */
export interface InvoiceSeller {
  name: string;
  unified_number: string;
  address: string | null;
  /** في الفاتورة الضريبية المبسطة فقط */
  vat_number: string | null;
}

/** invoices.buyer */
export interface InvoiceBuyer {
  name: string | null;
  /** مخفي جزئياً: «•••••••567» */
  phone: string | null;
}

/** بيانات البائع في الفاتورة: الاسم التجاري والرقم الوطني الموحد والعنوان، والرقم الضريبي في «مسجّل» فقط */
export function invoiceSeller(center: InvoiceCenter, type: InvoiceType, vat: VatSettings | null | undefined): InvoiceSeller {
  return {
    name: center.legal_name,
    unified_number: center.unified_number,
    address: center.invoice_address ?? null,
    vat_number: type === "simplified_tax" ? (vat?.vat_number ?? null) : null,
  };
}

/** بيانات المشتري في الفاتورة: الجوال مخفي جزئياً، وبلا عنوان التسليم */
export function invoiceBuyer(name: string | null | undefined, phone: string | null | undefined): InvoiceBuyer {
  return { name: name?.trim() || null, phone: phone ? maskPhone(phone) : null };
}

/* ───────────── رمز QR لهيئة الزكاة (TLV بترميز Base64) ───────────── */

export interface ZatcaQrInput {
  /** اسم البائع */
  seller: string;
  /** الرقم الضريبي */
  vatNumber: string;
  /** وقت إصدار الفاتورة */
  at: Instant;
  /** الإجمالي شاملاً الضريبة بالهللة */
  total: number;
  /** الضريبة بالهللة */
  vat: number;
}

/** الوقت بصيغة ISO 8601 بتوقيت UTC بلا أجزاء الثانية: «2026-12-16T12:30:00Z» */
export function zatcaTimestamp(at: Instant): string {
  return new Date(toMs(at)).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** المبلغ بالريال بخانتين: 115000 ← «1150.00» */
export function formatZatcaAmount(halalas: number): string {
  if (!Number.isSafeInteger(halalas)) throw new RangeError(`مبلغ غير صالح: ${halalas}`);
  const abs = Math.abs(halalas);
  return `${halalas < 0 ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? B64[n & 63] : "=";
  }
  return out;
}

function base64ToBytes(value: string): Uint8Array {
  const clean = value.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 !== 0) throw new RangeError("Base64 غير صالح");
  const body = clean.replace(/=+$/, "");
  const out: number[] = [];
  for (let i = 0; i < body.length; i += 4) {
    const chunk = body.slice(i, i + 4);
    const n = [...chunk].reduce((acc, ch, k) => acc | (B64.indexOf(ch) << (18 - 6 * k)), 0);
    out.push((n >> 16) & 255);
    if (chunk.length > 2) out.push((n >> 8) & 255);
    if (chunk.length > 3) out.push(n & 255);
  }
  return Uint8Array.from(out);
}

/**
 * حمولة رمز QR للفاتورة الضريبية المبسطة: TLV بخمسة حقول ثم Base64 — 1 اسم البائع، 2 الرقم الضريبي،
 * 3 وقت الإصدار، 4 الإجمالي شاملاً الضريبة، 5 الضريبة. كل حقل: رقمه، ثم طوله بالبايت، ثم قيمته UTF-8.
 */
export function zatcaQrTlv(input: ZatcaQrInput): string {
  const encoder = new TextEncoder();
  const fields = [input.seller, input.vatNumber, zatcaTimestamp(input.at), formatZatcaAmount(input.total), formatZatcaAmount(input.vat)];
  const bytes: number[] = [];
  fields.forEach((value, index) => {
    const encoded = encoder.encode(value);
    if (encoded.length === 0 || encoded.length > 255) throw new RangeError(`حقل QR رقم ${index + 1} فارغ أو أطول من 255 بايتاً`);
    bytes.push(index + 1, encoded.length, ...encoded);
  });
  return bytesToBase64(Uint8Array.from(bytes));
}

/** يفك حمولة TLV إلى حقولها (للاختبار وصفحة التحقق) */
export function decodeZatcaQrTlv(payload: string): { tag: number; value: string }[] {
  const bytes = base64ToBytes(payload);
  const decoder = new TextDecoder();
  const fields: { tag: number; value: string }[] = [];
  let i = 0;
  while (i < bytes.length) {
    if (i + 2 > bytes.length) throw new RangeError("TLV ناقص");
    const tag = bytes[i];
    const length = bytes[i + 1];
    if (i + 2 + length > bytes.length) throw new RangeError("TLV ناقص");
    fields.push({ tag, value: decoder.decode(bytes.subarray(i + 2, i + 2 + length)) });
    i += 2 + length;
  }
  return fields;
}

/** حمولة QR للفاتورة: للضريبية المبسطة برقم ضريبي فقط، وإلا null (فاتورة المبيعات بلا رمز الهيئة) */
export function invoiceQrPayload(invoice: {
  type: InvoiceType;
  seller_name: string;
  vat_number: string | null;
  issued_at: Instant;
  total: number;
  vat_amount: number;
}): string | null {
  if (invoice.type !== "simplified_tax" || !invoice.vat_number) return null;
  return zatcaQrTlv({ seller: invoice.seller_name, vatNumber: invoice.vat_number, at: invoice.issued_at, total: invoice.total, vat: invoice.vat_amount });
}
