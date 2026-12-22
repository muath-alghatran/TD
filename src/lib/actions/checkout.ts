"use server";
/**
 * Server Actions إتمام طلب القطع (برومت v3.0 §4.3 و§4.4، والملحق ب 5.2). الترتيب (خطة v3.0 §8): تحقق
 * zod، ثم الجلسة، ثم حد المحاولات للنموذج العام، ثم placeOrder — والقاعدة تعيد حساب كل سعر والرسوم،
 * وترفض التوصيل الممنوع أو المطفأ، ونفس معرّف الإرسال يرجع الطلب نفسه. الأخطاء نصوص عربية قصيرة.
 */
import { cookies, headers } from "next/headers";
import { ORDERS_HINT_COOKIE, ORDERS_HINT_MAX_AGE } from "@/components/home/orders-hint";
import { onVercel } from "@/lib/db/driver";
import { DB_ERROR_TEXT, toDbError } from "@/lib/db/errors";
import { sessionExecutor } from "@/lib/db/exec";
import { listAddresses, placeOrder } from "@/lib/db/orders";
import { getSession } from "@/lib/db/session";
import type { RequestsRow } from "@/lib/db/types";
import { allowPublicForm, clientIp } from "@/lib/rate-limit";
import { serverRateLimiter } from "@/lib/rate-limit.server";
import { checkoutSchema, orderIssues, type SavedAddress, type SentOrder, type SubmitCheckoutResult } from "@/lib/validation/order";

/** اسم النموذج في عدّاد المحاولات (public_form: 10 كل 10 دقائق لكل عنوان) */
const RATE_FORM = "checkout";

/** علامة «عنده طلبات» للرئيسية (بطاقة «طلباتي» تظهر لمن عنده طلب) — تُكتب مرة */
async function markHasOrders(): Promise<void> {
  try {
    const store = await cookies();
    if (store.get(ORDERS_HINT_COOKIE)?.value !== "1") {
      store.set(ORDERS_HINT_COOKIE, "1", { path: "/", sameSite: "lax", secure: onVercel(), httpOnly: false, maxAge: ORDERS_HINT_MAX_AGE });
    }
  } catch {
    // خارج Server Action لا تُكتب الكوكيز: العلامة تُصحَّح عند فتح الرئيسية
  }
}

function sentOf(row: RequestsRow): SentOrder {
  return {
    id: row.id,
    code: row.code,
    kind: "part",
    stage: row.stage,
    submitted_at: row.submitted_at,
    paused_ms: Number(row.paused_ms ?? 0),
    awaiting_since: row.awaiting_since,
    awaiting_fields: row.awaiting_fields,
    fulfillment: row.fulfillment,
    items_subtotal: row.items_subtotal,
    shipping_fee: row.shipping_fee,
    total: row.total,
  };
}

/**
 * «أرسل الطلب» من صفحة الإتمام. العميل لازم يكون داخلاً (الواجهة تفتح الدخول قبل النداء، ورد
 * not_authenticated يعيد فتحه). الطلب يُنشأ «تحت المراجعة» ببنوده وأسعارها ورسوم شحنه من جداول القائد،
 * أو «بانتظار بيانات منك» إن نقص رقم الهيكل المطلوب.
 */
export async function submitCheckout(input: unknown): Promise<SubmitCheckoutResult> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    const issue = orderIssues(parsed.error)[0];
    return { ok: false, error: issue?.message ?? DB_ERROR_TEXT.invalid_entry, code: "invalid_entry", field: issue?.field ?? null };
  }

  const session = await getSession();
  if (session.kind !== "customer") return { ok: false, error: DB_ERROR_TEXT.not_authenticated, code: "not_authenticated" };

  const db = await sessionExecutor();
  if (!(await allowPublicForm(serverRateLimiter(), RATE_FORM, clientIp(await headers())))) {
    return { ok: false, error: DB_ERROR_TEXT.rate_limited, code: "rate_limited" };
  }

  const result = await placeOrder({ db, customer: { id: session.customer.id, name: session.customer.name } }, parsed.data);
  if (!result.ok) return { ok: false, error: result.message, code: result.code, field: result.field };
  await markHasOrders();
  return { ok: true, request: sentOf(result.request) };
}

/** «عناويني»: عناوين العميل الداخل المحفوظة (الافتراضي أولاً)، أو قائمة فارغة للزائر */
export async function myAddresses(): Promise<SavedAddress[]> {
  const session = await getSession();
  if (session.kind !== "customer") return [];
  try {
    const rows = await listAddresses(await sessionExecutor(), session.customer.id);
    return rows.map((r) => ({
      id: r.id,
      city_id: r.city_id,
      recipient_name: r.recipient_name,
      recipient_phone: r.recipient_phone,
      district: r.district ?? "",
      short_address: r.short_address ?? "",
      street: r.street ?? "",
      building_number: r.building_number ?? "",
      additional_number: r.additional_number ?? "",
      postal_code: r.postal_code ?? "",
      notes: r.notes ?? "",
      is_default: r.is_default,
    }));
  } catch (error) {
    console.error("[checkout] تعذّرت قراءة العناوين", toDbError(error).code);
    return [];
  }
}
