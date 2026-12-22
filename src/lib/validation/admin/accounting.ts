/**
 * مدخلات المحاسبة المبسطة في لوحة التحكم (برومت v3.0 §5.8): تحقق zod في الخادم أولاً (خطة v3.0 §8)، ثم
 * الجلسة والصلاحية، ثم دالة القاعدة. بلا server-only: المتصفح يستعمل الدوال نفسها (تحويل الريال، الفلاتر).
 * المبالغ بالهللة أعداداً صحيحة، والمعدود يكتبه المشرف بالريال.
 */
import { z } from "zod";
import { addCalendarDays, riyadhDate } from "@/lib/domain/working-hours";

export const ACCOUNTING_MESSAGES = {
  invalid: "تعذّر الحفظ، حدّث الصفحة وجرّب مرة ثانية",
  counted: "اكتب المبلغ المعدود بالريال: أرقام فقط، وهللتان على الأكثر",
  day: "اختر يوماً صحيحاً: اليوم أو قبله",
  note: "الملاحظة حتى 500 حرف",
  reason: "اكتب سبب الإلغاء (3 أحرف على الأقل، وحتى 300)",
  range: "اختر مدى تواريخ صحيحاً: من يوم إلى يوم بعده، وحتى 400 يوم",
} as const;

const uuid = z.string().uuid(ACCOUNTING_MESSAGES.invalid);
const dayText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, ACCOUNTING_MESSAGES.day);

/** ريال بأرقام عربية أو لاتينية ← هللات، أو NaN لما لا يُفهم، أو null للفارغ */
export function parseSarToHalalas(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return Number.isFinite(input) && input >= 0 ? Math.round(input * 100) : Number.NaN;
  const text = input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[٫،,]/g, ".")
    .replace(/\s/g, "");
  if (text === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return Number.NaN;
  return Math.round(Number(text) * 100);
}

export const submitClosingSchema = z.object({
  day: dayText,
  /** بالهللة، يحوّلها المتصفح من الريال بـparseSarToHalalas */
  counted: z.number({ error: ACCOUNTING_MESSAGES.counted }).int(ACCOUNTING_MESSAGES.counted).min(0, ACCOUNTING_MESSAGES.counted).max(100_000_000_00, ACCOUNTING_MESSAGES.counted),
  note: z.string().trim().max(500, ACCOUNTING_MESSAGES.note).nullish(),
});

export const approveClosingSchema = z.object({ closing_id: uuid });

export const reconcileSchema = z.object({ payment_id: uuid, matched: z.boolean() });

export const creditNoteSchema = z.object({
  invoice_id: uuid,
  reason: z.string().trim().min(3, ACCOUNTING_MESSAGES.reason).max(300, ACCOUNTING_MESSAGES.reason),
});

export const revokeTokenSchema = z.object({ invoice_id: uuid });

export const rangeSchema = z
  .object({ from: dayText, to: dayText })
  .refine((r) => r.from <= r.to && (Date.parse(r.to) - Date.parse(r.from)) / 86_400_000 <= 400, ACCOUNTING_MESSAGES.range);

/** أول رسالة خطأ مع اسم حقلها */
export function firstAccountingIssue(error: z.ZodError): { message: string; field: string | null } {
  const issue = error.issues[0];
  if (!issue) return { message: ACCOUNTING_MESSAGES.invalid, field: null };
  const field = [...issue.path].reverse().find((p): p is string => typeof p === "string") ?? null;
  return { message: issue.message || ACCOUNTING_MESSAGES.invalid, field };
}

/* ───────────── فلاتر سجل المدفوعات (من الرابط) ───────────── */

export type PaymentMethodFilter = "cash" | "manual_link" | "moyasar";
export interface PaymentsFilters {
  from: string;
  to: string;
  method: PaymentMethodFilter | null;
  staff: string | null;
  /** payment | refund */
  kind: "payment" | "refund" | null;
  /** للرابط اليدوي: غير مطابق فقط */
  unreconciled: boolean;
}

const METHODS: readonly string[] = ["cash", "manual_link", "moyasar"];
const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

/** فلاتر السجل من معاملات الرابط، والافتراضي اليوم بتوقيت الرياض */
export function parsePaymentsFilters(params: Record<string, string | string[] | undefined>, now: Date = new Date()): PaymentsFilters {
  const today = riyadhDate(now);
  const day = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
  let from = day(one(params.from)) ?? today;
  let to = day(one(params.to)) ?? today;
  if (from > to) [from, to] = [to, from];
  const method = one(params.method);
  const staff = one(params.staff);
  const kind = one(params.kind);
  return {
    from,
    to,
    method: method && METHODS.includes(method) ? (method as PaymentMethodFilter) : null,
    staff: staff && z.string().uuid().safeParse(staff).success ? staff : null,
    kind: kind === "payment" || kind === "refund" ? kind : null,
    unreconciled: one(params.unreconciled) === "1",
  };
}

/** مدى من الرابط (from وto)، والافتراضي آخر «defaultDays» يوماً حتى اليوم بتوقيت الرياض، والأقصى 400 يوم */
export function parseRangeParams(params: Record<string, string | string[] | undefined>, defaultDays: number, now: Date = new Date()): { from: string; to: string } {
  const today = riyadhDate(now);
  const valid = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
  let to = valid(one(params.to)) ?? today;
  let from = valid(one(params.from)) ?? addCalendarDays(to, -(defaultDays - 1));
  if (from > to) [from, to] = [to, from];
  if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > 400) from = addCalendarDays(to, -400);
  return { from, to };
}
