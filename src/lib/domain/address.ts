/**
 * العنوان الوطني المختصر والجوال (الملحق أ 5.2، ومواصفة الشحن 5.2): العنوان المختصر 4 حروف لاتينية
 * ثم 4 أرقام، ويُطبَّع بتحويل الأرقام العربية وتكبير الحروف وإزالة المسافات قبل التحقق. والجوال يُخفى
 * جزئياً لمن لا يملك «رؤية الجوال كاملاً» وفي صفحة الفاتورة العامة.
 */

/** «RRRD2929» */
export const SHORT_ADDRESS_PATTERN = /^[A-Z]{4}[0-9]{4}$/;

function latinDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** «rrrd ٢٩٢٩» ← «RRRD2929»: أرقام لاتينية، وحروف كبيرة، بلا مسافات ولا شرطات */
export function normalizeShortAddress(input: string): string {
  return latinDigits(input).replace(/[\s ‏‎_-]+/g, "").toUpperCase();
}

/** صيغة العنوان المختصر بعد التطبيع (لا يطبّع بنفسه: احفظ ما يرجعه normalizeShortAddress) */
export function isShortAddress(value: string): boolean {
  return SHORT_ADDRESS_PATTERN.test(value);
}

/** يطبّع ويتحقق: العنوان المختصر الموحد، أو null */
export function parseShortAddress(input: string): string | null {
  const value = normalizeShortAddress(input);
  return isShortAddress(value) ? value : null;
}

/** يوحّد ما يكتبه العميل: أرقام عربية، ومسافات، و+966 أو 966 في أوله ← 05xxxxxxxx */
export function normalizePhone(input: string): string {
  const digits = latinDigits(input).replace(/\D/g, "");
  if (digits.startsWith("9665") && digits.length === 12) return `0${digits.slice(3)}`;
  if (digits.startsWith("009665") && digits.length === 14) return `0${digits.slice(5)}`;
  if (digits.startsWith("5") && digits.length === 9) return `0${digits}`;
  return digits;
}

/** جوال سعودي بصيغة 05xxxxxxxx */
export function isSaudiMobile(phone: string): boolean {
  return /^05\d{8}$/.test(phone);
}

/** 05xxxxxxxx ← 9665xxxxxxxx (روابط wa.me) */
export function phoneToInternational(phone: string): string {
  return `966${normalizePhone(phone).replace(/^0/, "")}`;
}

/** الجوال مخفياً جزئياً: آخر 3 أرقام فقط — «•••••••567» (نفس شكل وثيقة الصيانة) */
export function maskPhone(phone: string): string {
  const digits = latinDigits(phone).replace(/\D/g, "");
  if (digits.length < 4) return "•".repeat(digits.length);
  return `${"•".repeat(digits.length - 3)}${digits.slice(-3)}`;
}

/** حقول العنوان التي يفحصها addressGaps (أسماء أعمدة addresses) */
export interface AddressFields {
  recipient_name?: string | null;
  recipient_phone?: string | null;
  city_id?: string | null;
  district?: string | null;
  short_address?: string | null;
}

export type AddressGap = keyof AddressFields;

/**
 * الحقول الإلزامية الناقصة أو غير الصالحة: المستلم وجواله، والمدينة، والحي، والعنوان المختصر. رقم
 * المبنى والرقم الإضافي والرمز البريدي والموقع على الخريطة اختيارية.
 */
export function addressGaps(address: AddressFields | null | undefined): AddressGap[] {
  const a = address ?? {};
  const gaps: AddressGap[] = [];
  if (!a.recipient_name || a.recipient_name.trim().length < 2) gaps.push("recipient_name");
  if (!a.recipient_phone || !isSaudiMobile(normalizePhone(a.recipient_phone))) gaps.push("recipient_phone");
  if (!a.city_id) gaps.push("city_id");
  if (!a.district || !a.district.trim()) gaps.push("district");
  if (!a.short_address || parseShortAddress(a.short_address) === null) gaps.push("short_address");
  return gaps;
}
