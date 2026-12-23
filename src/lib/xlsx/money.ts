/**
 * التحويل بين الريال (ما يكتبه القائد في Excel) والهللة (ما في القاعدة) بلا أخطاء كسور عشرية: النص
 * يُفكَّك كتابةً لا بضرب عشري، والرقم القادم من Excel يُقبل إن كان ريالاً بمنزلتين كحد أقصى.
 */

/** هللة صحيحة → ريال رقم: 85000 → 850، 1250 → 12.5، 7 → 0.07 (أقصر تمثيل يعود بنفس الهللة) */
export function halalasToRiyal(halalas: number): number {
  return Math.round(halalas) / 100;
}

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** أرقام عربية وفارسية إلى لاتينية، وفاصل عشري عربي إلى نقطة */
export function latinDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٫]/g, ".")
    .replace(/[٬،]/g, ",");
}

export type MoneyParse = { ok: true; halalas: number } | { ok: false; reason: "not_number" | "negative" | "too_many_decimals" | "too_large" };

/** أكبر مبلغ نقبله: مليون ريال */
export const MAX_RIYAL = 1_000_000;

/** نص أو رقم بالريال → هللة. يقبل «1,250.50» و«850 ر.س» و«٨٥٠»، ويرفض السالب والحروف وأكثر من منزلتين */
export function parseRiyalToHalalas(input: string | number): MoneyParse {
  let text: string;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return { ok: false, reason: "not_number" };
    if (input < 0) return { ok: false, reason: "negative" };
    const halalas = Math.round(input * 100);
    // رقم Excel الثنائي قد يحمل ضجيجاً صغيراً (1234.5600000000002)، وما فوقه منزلة ثالثة حقيقية
    if (Math.abs(input * 100 - halalas) > 1e-6) return { ok: false, reason: "too_many_decimals" };
    return halalas > MAX_RIYAL * 100 ? { ok: false, reason: "too_large" } : { ok: true, halalas };
  }
  text = latinDigits(input).trim();
  text = text.replace(/(ر\.?\s?س\.?|ريال|SAR|sar)/g, "").replace(/[\s\u00a0\u200f\u200e]/g, "");
  if (text.startsWith("-") || text.startsWith("−")) return { ok: false, reason: /^[-−]\d/.test(text) ? "negative" : "not_number" };
  text = text.replace(/,/g, "");
  const m = /^(\d+)(?:\.(\d*))?$/.exec(text);
  if (!m) return { ok: false, reason: "not_number" };
  const fraction = (m[2] ?? "").replace(/0+$/, "");
  if (fraction.length > 2) return { ok: false, reason: "too_many_decimals" };
  const whole = Number(m[1]);
  if (whole > MAX_RIYAL) return { ok: false, reason: "too_large" };
  const halalas = whole * 100 + Number(fraction.padEnd(2, "0") || "0");
  return halalas > MAX_RIYAL * 100 ? { ok: false, reason: "too_large" } : { ok: true, halalas };
}

/** هللة → نص ريال للعرض بمنزلتين عند الحاجة: «850»، «1,250.5» → «1,250.50» */
export function formatRiyal(halalas: number | null): string {
  if (halalas === null) return "—";
  const whole = Math.floor(halalas / 100);
  const rest = halalas % 100;
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return rest === 0 ? grouped : `${grouped}.${String(rest).padStart(2, "0")}`;
}
