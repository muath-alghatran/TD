import "server-only";
/**
 * ما بعد الطلب فوق المنفّذ بجلسة العميل (برومت v3.0 §4.1): كل دالة نداء واحد لدالة قاعدة تتحقق من المالك
 * والمرحلة وتكتب الحدث، فلا منطق أعمال هنا. الأخطاء DbError بالرسالة الثابتة.
 */
import type { Executor } from "@/lib/db/exec/types";
import type { ArrivalChecksRow, RequestsRow, ReturnsRow } from "@/lib/db/types";
import type { ReturnFormInput } from "@/lib/validation/after";

/** «ألغِ الطلب» قبل الدفع */
export function customerCancel(db: Executor, request: string, reason?: string | null): Promise<RequestsRow> {
  return db.rpc("customer_cancel", { p_request: request, p_reason: reason ?? null });
}

/** «أكمل بياناتك»: رقم الهيكل أو صورة الاستمارة أو العنوان، فيستأنف العدّاد وينتقل لـ«تحت المراجعة» إن اكتمل */
export function customerResume(db: Executor, request: string, data: { vin?: string | null; istimara_media_id?: string | null; address_id?: string | null }): Promise<RequestsRow> {
  const clean = {
    ...(data.vin ? { vin: data.vin } : {}),
    ...(data.istimara_media_id ? { istimara_media_id: data.istimara_media_id } : {}),
    ...(data.address_id ? { address_id: data.address_id } : {}),
  };
  return db.rpc("customer_resume", { p_request: request, p_data: clean });
}

/** «صحّح العنوان»: updated مباشرة، أو requested طلب يراجعه المشرف (بعد البوليصة أو بمدينة أخرى) */
export function customerUpdateAddress(db: Executor, request: string, addressId: string): Promise<{ status: "updated" | "requested" }> {
  return db.rpc("customer_update_address", { p_request: request, p_address_id: addressId });
}

/** «وصلت سليمة؟»: الناقص أو التالف يفتح «تحتاج تدخل» ولا يُغلق الطلب */
export function arrivalCheck(db: Executor, request: string, cartonsReceived: number, ok: boolean, note?: string | null): Promise<ArrivalChecksRow> {
  return db.rpc("arrival_check", { p_request: request, p_cartons_received: cartonsReceived, p_ok: ok, p_note: note ?? null });
}

/** طلب إرجاع (عدول) أو بلاغ تلف أو ضمان: يصدر إيصالاً برقمه */
export function submitReturn(db: Executor, input: ReturnFormInput): Promise<ReturnsRow> {
  return db.rpc("submit_return", {
    p_request: input.request,
    p_return: { type: input.type, reason: input.reason || null, items: input.items, photos: input.photos ?? [] },
  });
}
