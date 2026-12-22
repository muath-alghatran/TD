/**
 * مدخلات شاشات العملاء في لوحة التحكم (برومت v3.0 §5.7): تحقق zod في الخادم أولاً، ثم الجلسة والصلاحية،
 * ثم دالة القاعدة. بلا server-only: الأنواع والمخططات آمنة للمتصفح.
 */
import { z } from "zod";

export const CUSTOMER_MESSAGES = {
  invalid: "تعذّر الحفظ، حدّث الصفحة وجرّب مرة ثانية",
  customer: "العميل غير صحيح",
  note: "اكتب الملاحظة: من حرفين إلى 1000 حرف",
  reason: "اكتب سبب الحظر: من 3 أحرف إلى 200",
} as const;

export const CUSTOMERS_PAGE_SIZE = 25;
export const MAX_QUERY_LENGTH = 80;
export const MAX_NOTE_LENGTH = 1000;

export const customerIdSchema = z.uuid({ error: CUSTOMER_MESSAGES.customer });

export const CUSTOMER_FILTERS = ["all", "blocked", "ok"] as const;
export type CustomerFilter = (typeof CUSTOMER_FILTERS)[number];

/** معاملات الرابط: البحث والفلتر والصفحة. القيم الخاطئة تُهمل ولا تُسقط الصفحة */
export function parseCustomersQuery(params: Record<string, string | string[] | undefined>): { q: string; filter: CustomerFilter; page: number } {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = first(params.q).trim().slice(0, MAX_QUERY_LENGTH);
  const filter = (CUSTOMER_FILTERS as readonly string[]).includes(first(params.f)) ? (first(params.f) as CustomerFilter) : "all";
  const page = Math.max(1, Math.min(10_000, Math.floor(Number(first(params.page))) || 1));
  return { q, filter, page };
}

export const addNoteSchema = z.object({
  customer_id: customerIdSchema,
  body: z
    .string({ error: CUSTOMER_MESSAGES.note })
    .transform((v) => v.trim())
    .pipe(z.string().min(2, { error: CUSTOMER_MESSAGES.note }).max(MAX_NOTE_LENGTH, { error: CUSTOMER_MESSAGES.note })),
});

/** الحظر يطلب سبباً، وفكّه لا */
export const setBlockedSchema = z
  .object({
    customer_id: customerIdSchema,
    blocked: z.boolean(),
    reason: z.string().trim().max(200, { error: CUSTOMER_MESSAGES.reason }).optional().nullable(),
  })
  .refine((v) => !v.blocked || (v.reason ?? "").trim().length >= 3, { error: CUSTOMER_MESSAGES.reason, path: ["reason"] });

export function firstCustomerIssue(error: z.ZodError): { message: string; field: string | null } {
  const issue = error.issues[0];
  return { message: issue?.message ?? CUSTOMER_MESSAGES.invalid, field: typeof issue?.path?.[0] === "string" ? issue.path[0] : null };
}
