/**
 * رموز الطلبات والوثائق والروابط (الملحق ب البند 8): الرمز من عدّاد بقيد فريد في القاعدة لا بصمة
 * المعرّف (orderCode في src/lib/orders.ts يتكرر باحتمال 50% عند نحو 350 طلباً)، ورقم الوثيقة
 * «TD-K-» ثم رقم الطلب، والروابط العامة برمز عشوائي طويل لا يُخمَّن.
 */

export const REQUEST_CODE_PREFIX = "TD-";
export const DOCUMENT_NUMBER_PREFIX = "TD-K-";
/** أقل عدد أرقام في الرمز: «TD-00042» */
const MIN_DIGITS = 5;

function latinDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function counterDigits(n: number): string {
  if (!Number.isSafeInteger(n) || n < 1) throw new RangeError(`رقم عدّاد غير صالح: ${n}`);
  return String(n).padStart(MIN_DIGITS, "0");
}

/** رمز الطلب من قيمة العدّاد request_code: 42 ← «TD-00042»، و123456 ← «TD-123456» */
export function formatRequestCode(n: number): string {
  return `${REQUEST_CODE_PREFIX}${counterDigits(n)}`;
}

/** رقم العدّاد من رمز يكتبه المشرف في البحث: «TD-00042» أو «td 42» أو بأرقام عربية، وإلا null */
export function parseRequestCode(input: string): number | null {
  const m = /^TD[-\s]?(\d{1,15})$/.exec(latinDigits(input).trim().toUpperCase());
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

/** الرمز بصيغته الموحدة، أو null إن لم يكن رمز طلب */
export function normalizeRequestCode(input: string): string | null {
  const n = parseRequestCode(input);
  return n === null ? null : formatRequestCode(n);
}

/** رقم وثيقة الصيانة «TD-K-» ثم رقم الطلب: «TD-00042» ← «TD-K-00042» (أو من قيمة العدّاد مباشرة) */
export function formatDocumentNumber(code: string | number): string {
  const digits = typeof code === "number" ? counterDigits(code) : latinDigits(code).replace(/\D/g, "");
  if (!digits) throw new RangeError(`رمز طلب غير صالح: ${String(code)}`);
  return `${DOCUMENT_NUMBER_PREFIX}${digits}`;
}

const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** رمز عشوائي آمن بترميز base64url بلا حشو: 24 بايتاً (192 بت) ← 32 حرفاً */
export function randomToken(bytes: number = 24): string {
  const size = Math.max(16, Math.floor(bytes));
  const random = globalThis.crypto.getRandomValues(new Uint8Array(size));
  let out = "";
  for (let i = 0; i < random.length; i += 3) {
    const b0 = random[i];
    const b1 = random[i + 1] ?? 0;
    const b2 = random[i + 2] ?? 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    const chars = i + 2 < random.length ? 4 : i + 1 < random.length ? 3 : 2;
    for (let c = 0; c < chars; c++) out += BASE64URL[(triple >> (18 - 6 * c)) & 63];
  }
  return out;
}

/** شكل رمز صالح في المسار (/invoice و/verify و/review) قبل أي قراءة: base64url أو hex من 22 إلى 128 حرفاً */
export function isToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{22,128}$/.test(value);
}
