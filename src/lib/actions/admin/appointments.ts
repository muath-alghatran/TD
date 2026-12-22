"use server";
/**
 * Server Actions قسم المواعيد (برومت v3.0 §5.1 و§5.3). الترتيب في كل نداء (خطة v3.0 §8): تحقق zod، ثم الجلسة
 * والصلاحية (approve) في الخادم، ثم دالة القاعدة order_reschedule وهي تتحقق مرة ثانية (الصلاحية، والمرحلة،
 * وصحة الموعد وسعة المجموعة) وتسجل الحدث بالقديم والجديد والسبب. رسالة واتساب التأجيل من القالب
 * message_templates.key = 'reschedule' إن وُجد، ويُبنى رابطها في الخادم عند الضغط فلا يدخل الجوال الكامل
 * صفحة من لا يملك view_full_phone. التأجيل لا يمس محتوى الموقع العام فلا revalidateContent.
 */
import { unstable_rethrow } from "next/navigation";
import { loadRescheduleTemplate } from "@/lib/db/admin/appointments";
import { customerWhatsAppLink } from "@/lib/admin/orders/message";
import { fillTemplate } from "@/lib/data/messages";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { requireStaff } from "@/lib/db/session";
import { formatRiyadhDay } from "@/lib/domain/working-hours";
import { firstTodayIssue, rescheduleMessageSchema, rescheduleSchema, slotLoadSchema } from "@/lib/validation/admin/today";

export interface AppointmentFailure {
  ok: false;
  error: string;
  code: string;
  field?: string | null;
}

export type AppointmentResult<T extends object = Record<never, never>> = ({ ok: true } & T) | AppointmentFailure;

function invalid(error: import("zod").ZodError): AppointmentFailure {
  const issue = firstTodayIssue(error);
  return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
}

function failure(scope: string, error: unknown): AppointmentFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  if (e.code !== "42501" && e.code !== "22023" && e.code !== "PT401" && e.code !== "PT404" && e.code !== "P0001") {
    console.error(`[admin:appointments] ${scope}`, e.code, String(e.dbMessage));
  }
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

/** يؤجل موعداً معتمداً (يحتاج approve). ترجع هل في القالب رسالة واتساب للعميل */
export async function rescheduleAppointmentAction(input: unknown): Promise<AppointmentResult<{ date: string; time: string; has_message: boolean }>> {
  const parsed = rescheduleSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  try {
    const { db } = await requireStaff("approve", { onFail: "throw" });
    const row = await db.rpc("order_reschedule", { p_request: data.request_id, p_date: data.date, p_time: data.time, p_reason: data.reason ?? null });
    const template = await loadRescheduleTemplate(db);
    return { ok: true, date: row.approved_date ?? data.date, time: (row.approved_time ?? data.time).slice(0, 5), has_message: template !== null };
  } catch (error) {
    return failure("order_reschedule", error);
  }
}

/** رابط wa.me لرسالة التأجيل من القالب (null لا قالب). يُفتح بالضغط من المشرف، ولا إرسال آلي */
export async function rescheduleWhatsappAction(input: unknown): Promise<AppointmentResult<{ url: string | null }>> {
  const parsed = rescheduleMessageSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  try {
    const { db } = await requireStaff("approve", { onFail: "throw" });
    const [template, request] = await Promise.all([
      loadRescheduleTemplate(db),
      db.selectOne("requests", { columns: ["id", "customer_name", "customer_phone", "service_label"], filters: [{ column: "id", op: "eq", value: data.request_id }] }),
    ]);
    if (!template) return { ok: true, url: null };
    if (!request) return { ok: false, error: dbErrorText(toDbError(new Error("not_found"))), code: "not_found" };
    const message = fillTemplate(template, {
      name: request.customer_name,
      service: request.service_label,
      date: formatRiyadhDay(data.date),
      time: data.time,
    });
    return { ok: true, url: customerWhatsAppLink(request.customer_phone, message) };
  } catch (error) {
    return failure("reschedule_whatsapp", error);
  }
}

export interface SlotLoadRow {
  time: string;
  total: number;
  alignment: number;
  electrical: number;
}

/** حِمل مواعيد يوم (من دالة القاعدة) لاختيار موعد التأجيل */
export async function slotLoadAction(input: unknown): Promise<AppointmentResult<{ rows: SlotLoadRow[] }>> {
  const parsed = slotLoadSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("approve", { onFail: "throw" });
    const rows = await db.rpc("order_slot_load", { p_date: parsed.data.date });
    return { ok: true, rows: rows.map((r) => ({ time: r.time.slice(0, 5), total: r.total, alignment: r.alignment, electrical: r.electrical })) };
  } catch (error) {
    return failure("order_slot_load", error);
  }
}
