/**
 * نصوص الطلب للعرض عند العميل واللوحة: الموعد والمبلغ ونوع الدفع، من صف الطلب فقط.
 * التواريخ سرد بشري بالأرقام العربية، والساعة والمبلغ بيانات بأرقام لاتينية.
 */
import { formatDayDate } from "./format";
import { clock12 } from "./hours";
import { formatSar } from "./money";

type PaymentType = "full" | "deposit" | "cash";

const PAYMENT_TYPE_NAME: Record<PaymentType, string> = {
  full: "المبلغ كامل",
  deposit: "عربون",
  cash: "كاش في المركز",
};

/** ما يقرأه سطر الموعد من الطلب (صف القاعدة أو أي شكل بهذه الحقول) */
interface WhenSource {
  stage: string;
  approved_date: string | null;
  approved_time: string | null;
  slot_date: string | null;
  slot_time: string | null;
}

/** «2026-12-02» ← تاريخ محلي (منتصف النهار لتفادي انزلاق المنطقة الزمنية) */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/** تاريخ محلي ← «2026-12-02» */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** «الثلاثاء 2 ديسمبر، 10:00 ص» */
export function slotLabel(day: string | null, time: string | null): string | null {
  if (!day) return null;
  const date = formatDayDate(parseDay(day));
  return time ? `${date}، ${clock12(time)}` : date;
}

/** سطر الموعد: المعتمد، أو المطلوب، أو وعد الرد */
export function requestWhen(r: WhenSource): string {
  const approved = slotLabel(r.approved_date, r.approved_time);
  if (approved && r.stage !== "requested") return `الموعد: ${approved}`;
  const requested = slotLabel(r.slot_date, r.slot_time);
  if (r.stage === "requested") {
    return requested
      ? `طلبت موعد ${requested}، والرد على واتساب خلال 12 ساعة كحد أقصى`
      : "الرد على واتساب خلال 12 ساعة كحد أقصى";
  }
  return requested ? `الموعد المطلوب: ${requested}` : "";
}

/** «100 ر.س، عربون» أو null قبل الاعتماد */
export function amountLabel(r: { amount: number | null; payment_type: PaymentType | null }): string | null {
  if (r.amount === null) return null;
  const type = r.payment_type ? `، ${PAYMENT_TYPE_NAME[r.payment_type]}` : "";
  return `${formatSar(r.amount)} ر.س${type}`;
}
