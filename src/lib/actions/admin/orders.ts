"use server";
/**
 * Server Actions قسم الطلبات (برومت v3.0 §5.3 والملحق ب): الترتيب في كل نداء (خطة v3.0 §8): تحقق zod،
 * ثم الجلسة والصلاحية في الخادم (requireStaff/requireLeader بـ onFail: "throw")، ثم دالة القاعدة بالمرحلة
 * المتوقعة وقفل الصف، وهي تتحقق من الصلاحية بنفسها مرة ثانية (has_permission وRLS): نداء مباشر من مشرف
 * بلا «الاسترداد» يُرفض هنا وفي القاعدة. المبلغ في الاعتماد لا يُرسل من الواجهة أصلاً: تحسبه القاعدة من
 * البنود والرسوم. الأخطاء نصوص عربية من dbErrorText. التسعير فقط يحدّث الموقع (وسم الأسعار).
 */
import { unstable_rethrow } from "next/navigation";
import type { ZodError } from "zod";
import {
  buildKashfiya,
  kashfiyaToForm,
  needsKashfiya,
  type KashfiyaIssue,
} from "@/lib/admin/orders/kashfiya";
import { customerWhatsAppLink } from "@/lib/admin/orders/message";
import type { OrderMessageKey } from "@/lib/admin/orders/templates";
import { TAGS } from "@/lib/data/tags";
import { getDocumentContext } from "@/lib/data/documents";
import {
  loadCustomerPhone,
  loadOrderSettings,
  ordersVersionOf,
} from "@/lib/db/admin/orders";
import { buildOrderMessage } from "@/lib/db/admin/orders-message";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { eq } from "@/lib/db/exec/types";
import { revalidateContent } from "@/lib/db/revalidate";
import {
  requireLeader,
  requireStaff,
  type StaffContext,
} from "@/lib/db/session";
import type { PermissionKey } from "@/lib/domain/permissions";
import type { PaymentStatus, RequestStage } from "@/lib/domain/types";
import { kashfiyaParts } from "@/lib/kashfiya-parts";
import {
  addItemsSchema,
  approveSchema,
  cancelSchema,
  confirmPaymentSchema,
  decideDiscountSchema,
  deliverSchema,
  firstOrderIssue,
  issueInvoiceSchema,
  itemAvailabilitySchema,
  markOpenedSchema,
  markSentSchema,
  matchItemSchema,
  noteSchema,
  refundSchema,
  requestDataSchema,
  requestDiscountSchema,
  rescheduleSchema,
  resolvePriceRequestSchema,
  towBandSchema,
  towDriverSchema,
  transitionSchema,
  ORDER_MESSAGES,
} from "@/lib/validation/admin/orders";

export interface OrderActionFailure {
  ok: false;
  /** نص عربي يُعرض كما هو */
  error: string;
  /** رسالة القاعدة الثابتة (forbidden، stage_mismatch …) أو invalid_entry */
  code: string;
  field?: string | null;
  /** أخطاء الكشفية بحقولها */
  issues?: KashfiyaIssue[];
}

export type OrderActionResult<T extends object = Record<never, never>> =
  | ({ ok: true } & T)
  | OrderActionFailure;

/** ما يحتاجه المتصفح بعد أي تغيير على الطلب */
export interface OrderState {
  stage: RequestStage;
  payment_status: PaymentStatus;
}

function invalid(error: ZodError): OrderActionFailure {
  const issue = firstOrderIssue(error);
  return {
    ok: false,
    error: issue.message,
    code: "invalid_entry",
    field: issue.field,
  };
}

function failure(scope: string, error: unknown): OrderActionFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  // المنع والقيم الخاطئة والتعارض المتوقع لا تُسجَّل، وغيرها عيب يُسجَّل (بلا قيم)
  if (!["42501", "22023", "23505", "PT401", "PT404", "P0001"].includes(e.code))
    console.error(`[admin:orders] ${scope}`, e.code, String(e.dbMessage));
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

type Row = { stage: RequestStage; payment_status: PaymentStatus };
const stateOf = (row: Row): OrderState => ({
  stage: row.stage,
  payment_status: row.payment_status,
});

async function staff(permission?: PermissionKey): Promise<StaffContext> {
  return requireStaff(permission, { onFail: "throw" });
}

/* ───────────── الاعتماد وما قبله ───────────── */

/** «اعتمد»: المبلغ تحسبه القاعدة من البنود والرسوم، والموظف يختار نوعه والمصدر والموعد والمخزون */
export async function approveOrderAction(
  input: unknown,
): Promise<OrderActionResult<{ state: OrderState; amount: number | null }>> {
  const parsed = approveSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff("approve");
    const row = await db.rpc("order_approve", {
      p_request: d.request_id,
      p_payment_type: d.payment_type,
      p_origin_id: d.origin_id ?? null,
      p_approved_date: d.approved_date ?? null,
      p_approved_time: d.approved_time ?? null,
      p_reservations: d.reservations,
      p_expected: d.expected,
    });
    return { ok: true, state: stateOf(row), amount: row.amount };
  } catch (error) {
    return failure("order_approve", error);
  }
}

/** «لم تتوفر» لبند قبل الاعتماد: يُحذف ويُسجَّل في الطلب المفقود */
export async function itemUnavailableAction(
  input: unknown,
): Promise<OrderActionResult<{ state: OrderState; total: number | null }>> {
  const parsed = itemAvailabilitySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await staff("approve");
    const row = await db.rpc("order_item_unavailable", {
      p_item: parsed.data.item_id,
      p_expected: parsed.data.expected,
    });
    return { ok: true, state: stateOf(row), total: row.total };
  } catch (error) {
    return failure("order_item_unavailable", error);
  }
}

/** تراجع عن «لم تتوفر» */
export async function itemRestoreAction(
  input: unknown,
): Promise<OrderActionResult<{ state: OrderState; total: number | null }>> {
  const parsed = itemAvailabilitySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await staff("approve");
    const row = await db.rpc("order_item_restore", {
      p_item: parsed.data.item_id,
      p_expected: parsed.data.expected,
    });
    return { ok: true, state: stateOf(row), total: row.total };
  } catch (error) {
    return failure("order_item_restore", error);
  }
}

/** «بانتظار بيانات منك»: يوقف عدّاد الرد حتى يكمل العميل */
export async function requestDataAction(
  input: unknown,
): Promise<OrderActionResult<{ state: OrderState }>> {
  const parsed = requestDataSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await staff("approve");
    const row = await db.rpc("order_request_data", {
      p_request: parsed.data.request_id,
      p_fields: parsed.data.fields,
      p_expected: parsed.data.expected,
    });
    return { ok: true, state: stateOf(row) };
  } catch (error) {
    return failure("order_request_data", error);
  }
}

/* ───────────── المراحل والدفع ───────────── */

/** جهّز، ركّب، جاهز: انتقال بالمرحلة المتوقعة (الصلاحية والشروط في القاعدة) */
export async function transitionOrderAction(
  input: unknown,
): Promise<OrderActionResult<{ state: OrderState }>> {
  const parsed = transitionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff();
    const row = await db.rpc("transition_request", {
      p_request: d.request_id,
      p_expected: d.expected,
      p_to: d.to,
      p_reason: d.reason ?? null,
    });
    return { ok: true, state: stateOf(row) };
  } catch (error) {
    return failure("transition_request", error);
  }
}

/** ألغِ بسبب: صلاحية «الإلغاء» */
export async function cancelOrderAction(
  input: unknown,
): Promise<OrderActionResult<{ state: OrderState }>> {
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff("cancel");
    const row = await db.rpc("transition_request", {
      p_request: d.request_id,
      p_expected: d.expected,
      p_to: "cancelled",
      p_reason: d.reason,
    });
    return { ok: true, state: stateOf(row) };
  } catch (error) {
    return failure("cancel", error);
  }
}

/** «أكّد الدفع» كاشاً أو برابط يدوي برقم مرجع فريد */
export async function confirmPaymentAction(
  input: unknown,
): Promise<OrderActionResult<{ state: OrderState }>> {
  const parsed = confirmPaymentSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff("confirm_payment");
    const row = await db.rpc("confirm_payment", {
      p_request: d.request_id,
      p_method: d.method,
      p_amount: d.amount,
      p_reference: d.reference ?? null,
      p_note: d.note ?? null,
    });
    return { ok: true, state: stateOf(row) };
  } catch (error) {
    return failure("confirm_payment", error);
  }
}

/** «استرد»: بصلاحية الاسترداد وحدها، والخادم يرفض من لا يملكها قبل القاعدة */
export async function refundOrderAction(
  input: unknown,
): Promise<OrderActionResult<{ state: OrderState }>> {
  const parsed = refundSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff("refund");
    const row = await db.rpc("refund_payment", {
      p_request: d.request_id,
      p_amount: d.amount,
      p_reason: d.reason,
      p_method: d.method,
      p_reference: d.reference ?? null,
    });
    return { ok: true, state: stateOf(row) };
  } catch (error) {
    return failure("refund_payment", error);
  }
}

/** «أصدر الفاتورة» حين يحق */
export async function issueInvoiceAction(
  input: unknown,
): Promise<OrderActionResult<{ invoice_id: string; number: number }>> {
  const parsed = issueInvoiceSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await staff();
    const inv = await db.rpc("issue_invoice", {
      p_request: parsed.data.request_id,
    });
    return { ok: true, invoice_id: inv.id, number: inv.number };
  } catch (error) {
    return failure("issue_invoice", error);
  }
}

/* ───────────── الرسالة ───────────── */

/** نص الرسالة للمعاينة والتعديل (من القالب والبنود والوعد) */
export async function composeMessageAction(input: {
  request_id: string;
  key: OrderMessageKey | "approval";
}): Promise<OrderActionResult<{ key: OrderMessageKey; text: string }>> {
  try {
    const { db } = await staff();
    const settings = await loadOrderSettings(db);
    const built = await buildOrderMessage(
      db,
      String(input.request_id),
      input.key,
      settings,
    );
    if (!built)
      return { ok: false, error: ORDER_MESSAGES.invalid, code: "not_found" };
    return { ok: true, key: built.key, text: built.text };
  } catch (error) {
    return failure("compose_message", error);
  }
}

/** فتح wa.me: يسجّل «فُتحت» بمن ضغط ويرجع الرابط برقم العميل (لا يبدأ مهلة الدفع) */
export async function openWhatsAppAction(
  input: unknown,
): Promise<OrderActionResult<{ url: string; notification_id: string }>> {
  const parsed = markOpenedSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff();
    const target = await loadCustomerPhone(db, d.request_id);
    if (!target)
      return { ok: false, error: ORDER_MESSAGES.invalid, code: "not_found" };
    const row = await db.rpc("mark_message_opened", {
      p_request: d.request_id,
      p_template_key: d.template_key,
      p_body: d.body,
    });
    return {
      ok: true,
      url: customerWhatsAppLink(target.phone, d.body),
      notification_id: row.id,
    };
  } catch (error) {
    return failure("mark_message_opened", error);
  }
}

/** «أرسلتها»: يسجّل الإرسال ويبدأ مهلة الدفع */
export async function markSentAction(
  input: unknown,
): Promise<OrderActionResult<{ payment_link_sent_at: string | null }>> {
  const parsed = markSentSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await staff();
    const row = await db.rpc("mark_payment_link_sent", {
      p_request: parsed.data.request_id,
      p_notification: parsed.data.notification_id ?? null,
    });
    return { ok: true, payment_link_sent_at: row.payment_link_sent_at };
  } catch (error) {
    return failure("mark_payment_link_sent", error);
  }
}

/* ───────────── الموعد والسطحة ───────────── */

export async function rescheduleAction(
  input: unknown,
): Promise<OrderActionResult> {
  const parsed = rescheduleSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff("approve");
    await db.rpc("order_reschedule", {
      p_request: d.request_id,
      p_date: d.date,
      p_time: d.time,
      p_reason: d.reason ?? null,
    });
    return { ok: true };
  } catch (error) {
    return failure("order_reschedule", error);
  }
}

/** حِمل مواعيد يوم لعرض السعة قبل اختيار الموعد */
export async function slotLoadAction(
  date: string,
): Promise<
  OrderActionResult<{
    load: {
      time: string;
      total: number;
      alignment: number;
      electrical: number;
    }[];
  }>
> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)))
    return { ok: false, error: ORDER_MESSAGES.date, code: "invalid_entry" };
  try {
    const { db } = await staff();
    return {
      ok: true,
      load: await db.rpc("order_slot_load", { p_date: date }),
    };
  } catch (error) {
    return failure("order_slot_load", error);
  }
}

export async function setTowBandAction(
  input: unknown,
): Promise<OrderActionResult> {
  const parsed = towBandSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await staff("approve");
    await db.rpc("order_set_tow_band", {
      p_request: parsed.data.request_id,
      p_band: parsed.data.band,
    });
    return { ok: true };
  } catch (error) {
    return failure("order_set_tow_band", error);
  }
}

export async function setTowDriverAction(
  input: unknown,
): Promise<OrderActionResult> {
  const parsed = towDriverSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff("approve");
    await db.rpc("order_set_tow_driver", {
      p_request: d.request_id,
      p_name: d.name,
      p_phone: d.phone,
      p_plate: d.plate ?? null,
    });
    return { ok: true };
  } catch (error) {
    return failure("order_set_tow_driver", error);
  }
}

/* ───────────── التسعير والخصم والبنود ───────────── */

/** للقائد وحده: «سعّر لهذه السيارة» أو «سعر عام» أو لهذا الطلب فقط، بالضمان */
export async function resolvePriceRequestAction(
  input: unknown,
): Promise<OrderActionResult> {
  const parsed = resolvePriceRequestSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    await db.rpc("price_request_resolve", {
      p_price_request: d.price_request_id,
      p_price: d.price,
      p_scope: d.scope,
      p_warranty_months: d.warranty_months ?? null,
    });
    // سعر «لهذا الطلب فقط» لا يدخل جدول الأسعار، فلا يتغير الموقع
    if (d.scope !== "request") await refreshSite();
    return { ok: true };
  } catch (error) {
    return failure("price_request_resolve", error);
  }
}

async function refreshSite(): Promise<void> {
  try {
    await revalidateContent([TAGS.prices]);
  } catch (error) {
    unstable_rethrow(error);
    // الكتابة تمت: الموقع يتجدد خلال 60 ثانية حتى لو تعذّر التحديث الفوري
    console.error(
      "[admin:orders] تعذّر تحديث الموقع",
      error instanceof Error ? error.message : error,
    );
  }
}

export async function requestDiscountAction(
  input: unknown,
): Promise<OrderActionResult> {
  const parsed = requestDiscountSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff("approve");
    await db.rpc("request_discount", {
      p_request: d.request_id,
      p_amount: d.amount,
      p_percent: d.percent,
      p_reason: d.reason,
    });
    return { ok: true };
  } catch (error) {
    return failure("request_discount", error);
  }
}

/** القائد يقبل أو يرفض طلب الخصم */
export async function decideDiscountAction(
  input: unknown,
): Promise<OrderActionResult> {
  const parsed = decideDiscountSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    await db.rpc("decide_discount", {
      p_discount: d.discount_id,
      p_approve: d.approve,
      p_note: d.note ?? null,
    });
    return { ok: true };
  } catch (error) {
    return failure("decide_discount", error);
  }
}

/** بنود إصلاح بعد الفحص من قائمة الأسعار نفسها، وما لا سعر له طلب تسعير */
export async function addItemsAction(
  input: unknown,
): Promise<OrderActionResult<{ added: number }>> {
  const parsed = addItemsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff("approve");
    const rows = await db.rpc("add_request_items", {
      p_request: d.request_id,
      p_items: d.items.map((i) => ({
        item_type: i.item_type,
        item_ref: i.item_ref,
        grade: i.grade ?? null,
        quantity: i.quantity,
        ...(i.label ? { label: i.label } : {}),
      })),
    });
    return {
      ok: true,
      added: Array.isArray(rows) ? rows.length : d.items.length,
    };
  } catch (error) {
    return failure("add_request_items", error);
  }
}

/** مطابقة بند قطعة: رقم القطعة المعتمد وبدائله والماركة (قبل الشحن) */
export async function matchItemAction(
  input: unknown,
): Promise<OrderActionResult> {
  const parsed = matchItemSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff();
    const rows = await db.update(
      "request_items",
      {
        part_number: d.part_number,
        brand: d.brand ?? null,
        alternatives: d.alternatives,
      },
      [eq("id", d.item_id)],
    );
    if (rows.length === 0)
      return { ok: false, error: ORDER_MESSAGES.invalid, code: "forbidden" };
    return { ok: true };
  } catch (error) {
    return failure("match_item", error);
  }
}

/* ───────────── الملاحظات والتسليم ───────────── */

export async function addNoteAction(
  input: unknown,
): Promise<OrderActionResult> {
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db, staff: me } = await staff();
    await db.insert("request_notes", {
      request_id: parsed.data.request_id,
      body: parsed.data.body,
      author: me.id,
    });
    return { ok: true };
  } catch (error) {
    return failure("request_notes", error);
  }
}

/**
 * «سلّم»: لما عُمل في المركز تُحفظ الكشفية بجزأيها حسب خدمات الطلب في requests.kashfiya أولاً، ثم ينتقل
 * الطلب فتتولد وثيقة الصيانة في القاعدة (TD-K-) ويرجع رابطها. القطعة المشحونة أو المستلمة: بلا كشفية
 * ولا وثيقة، والفاتورة فيها الضمان.
 */
export async function deliverOrderAction(
  input: unknown,
): Promise<
  OrderActionResult<{
    state: OrderState;
    document: { number: string; token: string } | null;
  }>
> {
  const parsed = deliverSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staff();
    const request = await db.selectOne("requests", {
      columns: [
        "id",
        "kind",
        "service_key",
        "fulfillment",
        "kashfiya",
        "stage",
      ],
      filters: [eq("id", d.request_id)],
    });
    if (!request)
      return { ok: false, error: ORDER_MESSAGES.invalid, code: "not_found" };
    const onsite =
      request.kind === "booking" ||
      request.kind === "keys" ||
      request.kind === "tasfiya" ||
      (request.kind === "part" && request.fulfillment === "fit");
    if (onsite && request.kind !== "tow") {
      const services = await db.select("request_services", {
        columns: ["service_slug", "label", "sort"],
        filters: [eq("request_id", request.id)],
        order: [{ column: "sort" }],
      });
      const context = await getDocumentContext();
      const parts = kashfiyaParts(
        {
          kind: request.kind,
          service_key: request.service_key,
          services: services.map((s) => ({
            service_slug: s.service_slug,
            label: s.label,
            sort: s.sort,
          })),
        },
        context,
      );
      if (needsKashfiya(parts)) {
        const form =
          d.kashfiya ??
          (request.kashfiya ? kashfiyaToForm(request.kashfiya) : null);
        if (!form)
          return {
            ok: false,
            error: "عبّي الكشفية قبل التسليم: هي جزء من وثيقة الصيانة.",
            code: "kashfiya_required",
          };
        const built = buildKashfiya(form, parts);
        if (built.issues.length > 0)
          return {
            ok: false,
            error: built.issues[0].message,
            code: "invalid_entry",
            field: built.issues[0].path,
            issues: built.issues,
          };
        await db.update("requests", { kashfiya: built.kashfiya }, [
          eq("id", request.id),
        ]);
      }
    }
    const row = await db.rpc("transition_request", {
      p_request: d.request_id,
      p_expected: d.expected,
      p_to: "delivered",
      p_reason: null,
    });
    const doc = await db.selectOne("maintenance_documents", {
      columns: ["number", "token"],
      filters: [eq("request_id", request.id), eq("status", "valid")],
    });
    return {
      ok: true,
      state: stateOf(row),
      document: doc ? { number: doc.number, token: doc.token } : null,
    };
  } catch (error) {
    return failure("deliver", error);
  }
}

/** نسخة قائمة الطلبات للتحديث الحي (useLiveChanges) */
export async function ordersVersion(): Promise<string> {
  try {
    const { db } = await staff();
    return await ordersVersionOf(db);
  } catch {
    return "";
  }
}

/** قائمة الأسعار نفسها لبنود الإصلاح بعد الفحص: القطع المنشورة وخدمات شغل اليد والجودات */
export async function repairOptionsAction(): Promise<
  OrderActionResult<{
    parts: { key: string; name: string }[];
    labor: { key: string; name: string }[];
    grades: { key: string; name: string }[];
  }>
> {
  try {
    const { db } = await staff("approve");
    const [parts, services, grades] = await Promise.all([
      db.select("part_types", {
        columns: ["key", "name"],
        filters: [eq("published", true)],
        order: [{ column: "sort" }, { column: "key" }],
      }),
      db.select("services", {
        columns: ["slug", "name"],
        order: [{ column: "sort" }, { column: "slug" }],
      }),
      db.select("grades", {
        columns: ["key", "name"],
        order: [{ column: "sort" }, { column: "key" }],
      }),
    ]);
    return {
      ok: true,
      parts: parts.map((p) => ({ key: p.key, name: p.name })),
      labor: services.map((s) => ({ key: s.slug, name: s.name })),
      grades: grades.map((g) => ({ key: g.key, name: g.name })),
    };
  } catch (error) {
    return failure("repair_options", error);
  }
}
