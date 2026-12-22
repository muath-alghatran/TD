/**
 * مدخلات «اليوم» والمواعيد والبحث الشامل (برومت v3.0 §5.2 و§5.1): تحقق zod في الخادم أولاً (خطة v3.0 §8)، ثم
 * الجلسة والصلاحية، ثم دالة القاعدة. بلا server-only: آمنة للمتصفح.
 */
import { z } from "zod";
import { isDateKey } from "@/lib/domain/working-hours";

export const TODAY_MESSAGES = {
  invalid: "تعذّر الإرسال، حدّث الصفحة وجرّب مرة ثانية",
  date: "اختر تاريخاً صحيحاً",
  time: "اختر وقتاً من مواعيد الدوام",
  reason: "السبب أطول من 200 حرف",
  query: "اكتب حرفين على الأقل",
} as const;

const dateKey = z.string().refine(isDateKey, TODAY_MESSAGES.date);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, TODAY_MESSAGES.time);

/** تأجيل موعد معتمد (approved_date وapproved_time، والصلاحية approve في القاعدة) */
export const rescheduleSchema = z.object({
  request_id: z.string().uuid(TODAY_MESSAGES.invalid),
  date: dateKey,
  time: clock,
  reason: z.string().trim().max(200, TODAY_MESSAGES.reason).optional().nullable(),
});
export type RescheduleInput = z.infer<typeof rescheduleSchema>;

/** رابط واتساب لرسالة التأجيل: يُبنى في الخادم ولا يصل الجوال الكامل إلا بالضغط */
export const rescheduleMessageSchema = z.object({
  request_id: z.string().uuid(TODAY_MESSAGES.invalid),
  date: dateKey,
  time: clock,
});

/** حِمل يوم: لاختيار موعد التأجيل (السعة من slot_capacity) */
export const slotLoadSchema = z.object({ date: dateKey });

/** استعلام البحث الشامل: النص وحده، والتصنيف يُعاد حسابه في الخادم (buildSearchQuery) */
export const searchSchema = z.object({
  text: z.string().trim().min(2, TODAY_MESSAGES.query).max(80, TODAY_MESSAGES.invalid),
});

export function firstTodayIssue(error: z.ZodError): { message: string; field: string | null } {
  const issue = error.issues[0];
  if (!issue) return { message: TODAY_MESSAGES.invalid, field: null };
  const field = [...issue.path].reverse().find((p): p is string => typeof p === "string") ?? null;
  return { message: issue.message || TODAY_MESSAGES.invalid, field };
}
