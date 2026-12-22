"use server";
/**
 * Server Actions ما بعد الطلب (برومت v3.0 §4.1 و§4.5): إلغاء الطلب، وإكمال البيانات، وتصحيح العنوان،
 * وتأكيد وصول الكراتين، والتقييم لمرة واحدة، والإرجاع وبلاغ التلف، والطلب المفقود، ونسخة التحديث الحي.
 * الترتيب في كل نداء: تحقق zod، ثم الجلسة (العميل داخل لما فيه طلب)، ثم دالة القاعدة — وهي تتحقق
 * من المالك والمرحلة وتكتب الحدث. الأخطاء نصوص عربية قصيرة من خريطة الأخطاء الواحدة.
 */
import { headers } from "next/headers";
import { arrivalCheck, customerCancel, customerResume, customerUpdateAddress, submitReturn } from "@/lib/db/orders/after";
import { ordersVersion } from "@/lib/db/orders/mine";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { serviceExecutor, sessionExecutor } from "@/lib/db/exec";
import { getSession } from "@/lib/db/session";
import { submitReviewByToken } from "@/lib/db/tokens";
import { allowPublicForm, clientIp, isLocalIp } from "@/lib/rate-limit";
import { serverRateLimiter } from "@/lib/rate-limit.server";
import {
  arrivalCheckSchema,
  cancelOrderSchema,
  demandGapSchema,
  resumeOrderSchema,
  returnSchema,
  reviewSchema,
  updateAddressSchema,
} from "@/lib/validation/after";

export type AfterResult<T = Record<never, never>> = ({ ok: true } & T) | { ok: false; error: string; field?: string; code?: string };

function invalid(error: { issues: readonly { message: string; path: readonly PropertyKey[] }[] }): { ok: false; error: string; field?: string; code: string } {
  const issue = error.issues[0];
  return { ok: false, error: issue?.message ?? "البيانات غير صحيحة", field: issue ? String(issue.path[0] ?? "") || undefined : undefined, code: "invalid_entry" };
}

function failed(error: unknown, scope: string): { ok: false; error: string; code: string } {
  const e = toDbError(error);
  if (e.code !== "22023" && e.code !== "PT429" && e.code !== "PT404") console.error(`[orders] ${scope}`, e.code, String(e.dbMessage));
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

async function customerDb() {
  const session = await getSession();
  if (session.kind !== "customer") return null;
  return { db: await sessionExecutor(), customerId: session.customer.id };
}

const NOT_SIGNED = { ok: false, error: "سجّل دخولك أول", code: "not_authenticated" } as const;

export async function cancelOrderAction(input: unknown): Promise<AfterResult<{ stage: string }>> {
  const parsed = cancelOrderSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await customerDb();
  if (!ctx) return NOT_SIGNED;
  try {
    const row = await customerCancel(ctx.db, parsed.data.request, parsed.data.reason ?? null);
    return { ok: true, stage: row.stage };
  } catch (error) {
    return failed(error, "تعذّر إلغاء الطلب");
  }
}

export async function resumeOrderAction(input: unknown): Promise<AfterResult<{ stage: string; missing: string[] }>> {
  const parsed = resumeOrderSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await customerDb();
  if (!ctx) return NOT_SIGNED;
  try {
    const row = await customerResume(ctx.db, parsed.data.request, parsed.data);
    return { ok: true, stage: row.stage, missing: row.awaiting_fields ?? [] };
  } catch (error) {
    return failed(error, "تعذّر إكمال البيانات");
  }
}

export async function updateAddressAction(input: unknown): Promise<AfterResult<{ status: "updated" | "requested" }>> {
  const parsed = updateAddressSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await customerDb();
  if (!ctx) return NOT_SIGNED;
  try {
    const res = await customerUpdateAddress(ctx.db, parsed.data.request, parsed.data.address_id);
    return { ok: true, status: res.status };
  } catch (error) {
    return failed(error, "تعذّر تصحيح العنوان");
  }
}

export async function arrivalCheckAction(input: unknown): Promise<AfterResult<{ flagged: boolean }>> {
  const parsed = arrivalCheckSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await customerDb();
  if (!ctx) return NOT_SIGNED;
  try {
    const row = await arrivalCheck(ctx.db, parsed.data.request, parsed.data.cartons_received, parsed.data.ok, parsed.data.note ?? null);
    return { ok: true, flagged: row.cartons_received < row.cartons_expected || !row.ok };
  } catch (error) {
    return failed(error, "تعذّر تسجيل الوصول");
  }
}

export async function submitReturnAction(input: unknown): Promise<AfterResult<{ receipt_number: string; created_at: string; type: string }>> {
  const parsed = returnSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await customerDb();
  if (!ctx) return NOT_SIGNED;
  try {
    const row = await submitReturn(ctx.db, parsed.data);
    return { ok: true, receipt_number: row.receipt_number, created_at: row.created_at, type: row.type };
  } catch (error) {
    return failed(error, "تعذّر إرسال الطلب");
  }
}

/** التقييم برمزه: يعمل للزائر (الرابط من واتساب) ولا يشترط جلسة، والقاعدة تقبله مرة واحدة */
export async function submitReviewAction(input: unknown): Promise<AfterResult> {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    if (!(await allowPublicForm(serverRateLimiter(), "review", clientIp(await headers())))) return { ok: false, error: "محاولات كثيرة، انتظر شوي وجرّب مرة ثانية", code: "rate_limited" };
    const { token, ...review } = parsed.data;
    await submitReviewByToken(token, {
      part_rating: review.part_rating as 1 | 2 | 3 | 4 | 5,
      packing_rating: (review.packing_rating ?? null) as 1 | 2 | 3 | 4 | 5 | null,
      delivery_rating: (review.delivery_rating ?? null) as 1 | 2 | 3 | 4 | 5 | null,
      matched: review.matched ?? null,
      comment: review.comment || null,
      photo_media_id: review.photo_media_id ?? null,
      show_name: review.show_name ?? false,
    });
    return { ok: true };
  } catch (error) {
    return failed(error, "تعذّر حفظ التقييم");
  }
}

/** نسخة نصية لتغيّر طلبات العميل — يستطلعها التحديث الحي في المحلي وتحرس Realtime في Supabase */
export async function ordersVersionAction(): Promise<string> {
  const ctx = await customerDb();
  if (!ctx) return "anon";
  return ordersVersion(ctx.db, ctx.customerId);
}

/** الطلب المفقود: بحث بلا نتيجة وقطعة خارج النطاق وبند أُلغي لعدم توفره. لا يرمي ولا يعطّل تجربة العميل */
export async function logDemandGapAction(input: unknown): Promise<{ ok: boolean }> {
  const parsed = demandGapSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  try {
    const session = await getSession();
    if (session.kind === "customer") {
      // العميل بجلسته: يُنسب السجل له، وحدّه في الدالة نفسها
      await (await sessionExecutor()).rpc("log_demand_gap", { p_entry: parsed.data });
      return { ok: true };
    }
    // الزائر عبر الخادم بحد لكل عنوان: الدالة لا ينفّذها الزائر مباشرة (كان عدّاد الزوار واحداً يملؤه أي زائر)
    const ip = clientIp(await headers());
    if (!isLocalIp(ip) && !(await serverRateLimiter().allow("demand_gap", `ip:${ip}`))) return { ok: false };
    await serviceExecutor().rpc("log_demand_gap", { p_entry: parsed.data });
    return { ok: true };
  } catch (error) {
    const e = toDbError(error);
    if (e.code !== "PT429") console.error("[orders] تعذّر تسجيل الطلب المفقود", e.code);
    return { ok: false };
  }
}
