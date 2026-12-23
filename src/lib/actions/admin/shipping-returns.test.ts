/**
 * قرار الإرجاع واسترداده من الخادم (القرار 369، والملحق ب 5.7 و6.2): Server Actions على القاعدة المحلية
 * (PGlite) بجلسات الاختبار. الإرجاع كان يقف عند «بانتظار القرار» بلا طريق للخروج، وهذا الملف يمشي المسار
 * كله: القرار بصلاحية الاعتماد، والاسترداد بصلاحيته، والعدول للقائد وحده، والزائر مرفوض.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "@/lib/db/exec/types";

const session = vi.hoisted(() => ({ actor: { role: "anon" } as unknown }));

vi.mock("@/lib/db/local/session-cookie", () => ({
  readLocalActor: async () => session.actor,
  writeLocalSession: async (actor: unknown) => actor,
  clearLocalSession: async () => {},
}));
vi.mock("@/lib/db/revalidate", () => ({
  revalidateContent: async (tags: readonly string[]) => ({ tags: [...tags], remote: "skipped" }),
}));

import { DB_ERROR_TEXT } from "@/lib/db/errors";
import { LOCAL_STAFF, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { newCustomer, submitPartOrder } from "@/lib/db/sql/fixtures";
import { wrapDb, type TestDb } from "@/lib/db/sql/harness";
import { SHIPPING_MESSAGES } from "@/lib/validation/admin/shipping";
import { returnDecideAction, returnProgressAction, returnRefundAction } from "./shipping";

const staffActor = (index: number, aal: "aal1" | "aal2" = "aal1"): Actor => ({
  role: "authenticated",
  sub: LOCAL_STAFF[index].id,
  aal,
  email: staffEmail(LOCAL_STAFF[index].username),
});
const LEADER = staffActor(0, "aal2");
/** كل الصلاحيات القابلة للمنح، ومنها الاسترداد */
const SUPERVISOR = staffActor(1);
/** الاعتماد والشحن بلا الاسترداد */
const SUPERVISOR2 = staffActor(2);
const ANON: Actor = { role: "anon" };

let t: TestDb;

function as(actor: Actor): void {
  session.actor = actor;
}

/** طلب كشاف مسلَّم ومدفوع 450 ر.س (سعر الاختبار)، وعليه طلب إرجاع من العميل */
async function deliveredReturn(type: "withdrawal" | "our_error") {
  const customer = await newCustomer(t);
  const req = await submitPartOrder(t, customer, { items: [{ item_ref: "headlamp" }], fulfillment: "pickup" });
  await t.run(SUPERVISOR, "select public.approve_request($1, 'full', 'hail')", [req.id]);
  await t.run(SUPERVISOR, "select public.confirm_payment($1, 'cash', 45000)", [req.id]);
  for (const [from, to] of [["paid", "prep"], ["prep", "ready"], ["ready", "delivered"]]) {
    await t.run(SUPERVISOR, "select public.transition_request($1, $2, $3)", [req.id, from, to]);
  }
  const item = await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [req.id]);
  const body: Record<string, unknown> = { type, items: [{ request_item_id: item[0].id, quantity: 1 }] };
  if (type !== "withdrawal") body.reason = "وصلتني قطعة غير المطلوبة";
  const ret = await t.run<{ id: string }>(customer.actor, "select id from public.submit_return($1, $2::jsonb)", [req.id, JSON.stringify(body)]);
  return { request_id: req.id, return_id: ret[0].id };
}

const statusOf = async (id: string) => (await t.query<{ status: string }>("select status from public.returns where id = $1", [id]))[0].status;

beforeAll(async () => {
  t = wrapDb((await localDb()).pg);
}, 120_000);
afterAll(async () => {
  await resetLocalDb();
});
beforeEach(() => as(ANON));

describe("قرار الإرجاع من الخادم", () => {
  it("الزائر يُرفض بلا جلسة، والإرجاع يبقى بانتظار القرار", async () => {
    const { return_id } = await deliveredReturn("our_error");
    expect(await returnDecideAction({ return_id, decision: "approved" })).toMatchObject({ ok: false, code: "not_authenticated" });
    expect(await returnRefundAction({ return_id, amount: 45000, method: "cash" })).toMatchObject({ ok: false, code: "not_authenticated" });
    expect(await statusOf(return_id)).toBe("submitted");
  });

  it("الرفض والإغلاق بلا سبب يُرفضان قبل الجلسة والحقل الخاطئ الملاحظة", async () => {
    const { return_id } = await deliveredReturn("our_error");
    // بلا جلسة: الجواب خطأ الإدخال لا «سجّل دخولك»، فالفحص قبل قراءة الجلسة
    for (const actor of [ANON, SUPERVISOR]) {
      as(actor);
      for (const decision of ["rejected", "closed"] as const) {
        expect(await returnDecideAction({ return_id, decision, note: " ا " })).toEqual({
          ok: false,
          code: "invalid_entry",
          error: SHIPPING_MESSAGES.return_reason,
          field: "note",
        });
      }
      expect(await returnDecideAction({ return_id, decision: "refunded", note: "سبب كافٍ" })).toMatchObject({ ok: false, code: "invalid_entry" });
      expect(await returnRefundAction({ return_id, amount: 0, method: "cash" })).toMatchObject({ ok: false, code: "invalid_entry", field: "amount" });
    }
    expect(await statusOf(return_id)).toBe("submitted");
  });

  it("المسار كله لخطأ منا: موافقة، استلام، فحص، ثم استرداد بصلاحيته", async () => {
    const { request_id, return_id } = await deliveredReturn("our_error");

    // مشرف بلا الاسترداد يقرر ويستلم ويفحص، ولا يسترد
    as(SUPERVISOR2);
    expect(await returnDecideAction({ return_id, decision: "approved", note: "أرسلها مع نقل المدن" })).toEqual({ ok: true, status: "approved" });
    expect(await returnProgressAction({ return_id, status: "received" })).toEqual({ ok: true, status: "received" });
    expect(await returnProgressAction({ return_id, status: "inspected", inspection_result: "restock", shipping_borne_by: "centre" })).toEqual({ ok: true, status: "inspected" });
    expect(await returnRefundAction({ return_id, amount: 45000, method: "cash" })).toEqual({ ok: false, error: DB_ERROR_TEXT.forbidden, code: "forbidden" });
    expect(await statusOf(return_id)).toBe("inspected");

    // صاحب الاسترداد: المبلغ الخاطئ والتحويل بلا رقم عملية يُرفضان قبل القاعدة، والأكبر من المدفوع ترفضه القاعدة
    as(SUPERVISOR);
    expect(await returnRefundAction({ return_id, amount: 0, method: "cash" })).toMatchObject({ ok: false, code: "invalid_entry", field: "amount", error: SHIPPING_MESSAGES.refund_amount });
    expect(await returnRefundAction({ return_id, amount: 100.5, method: "cash" })).toMatchObject({ ok: false, code: "invalid_entry", field: "amount" });
    expect(await returnRefundAction({ return_id, amount: 45000, method: "manual_link", reference: "  " })).toMatchObject({
      ok: false,
      code: "invalid_entry",
      field: "reference",
      error: SHIPPING_MESSAGES.reference,
    });
    expect(await returnRefundAction({ return_id, amount: 45001, method: "cash" })).toEqual({ ok: false, error: DB_ERROR_TEXT.refund_exceeds_paid, code: "refund_exceeds_paid" });
    expect(await statusOf(return_id)).toBe("inspected");

    expect(await returnRefundAction({ return_id, amount: 45000, method: "manual_link", reference: "RET-REF-1" })).toEqual({ ok: true, status: "refunded", refund_amount: 45000 });
    const req = await t.query<{ payment_status: string }>("select payment_status from public.requests where id = $1", [request_id]);
    expect(req[0].payment_status).toBe("refunded");
    // انتهى: لا قرار ولا استرداد بعده
    expect(await returnDecideAction({ return_id, decision: "closed", note: "سبب كافٍ" })).toMatchObject({ ok: false, code: "stage_mismatch", error: DB_ERROR_TEXT.stage_mismatch });
    expect(await returnRefundAction({ return_id, amount: 100, method: "cash" })).toMatchObject({ ok: false, code: "stage_mismatch" });
  });

  it("العدول: المشرف يوافق ويفحص، والمبلغ ومن يتحمل الشحن للقائد وحده", async () => {
    const { return_id } = await deliveredReturn("withdrawal");
    as(SUPERVISOR);
    // من يتحمل شحن العدول لا يحدده غير القائد عند الموافقة
    expect(await returnDecideAction({ return_id, decision: "approved", shipping_borne_by: "customer" })).toEqual({ ok: false, error: DB_ERROR_TEXT.leader_only, code: "leader_only" });
    expect(await returnDecideAction({ return_id, decision: "approved" })).toEqual({ ok: true, status: "approved" });
    expect(await returnProgressAction({ return_id, status: "inspected", inspection_result: "restock" })).toEqual({ ok: true, status: "inspected" });
    // يملك الاسترداد لكن العدول ليس له
    expect(await returnRefundAction({ return_id, amount: 45000, method: "cash" })).toEqual({ ok: false, error: DB_ERROR_TEXT.leader_only, code: "leader_only" });
    expect(await statusOf(return_id)).toBe("inspected");

    as(LEADER);
    expect(await returnRefundAction({ return_id, amount: 40000, method: "cash", shipping_borne_by: "customer" })).toEqual({ ok: true, status: "refunded", refund_amount: 40000 });
    const row = await t.query<{ shipping_borne_by: string }>("select shipping_borne_by from public.returns where id = $1", [return_id]);
    expect(row[0].shipping_borne_by).toBe("customer");
  });

  it("الرفض بسببه يصل العميل في صفه", async () => {
    const { return_id } = await deliveredReturn("our_error");
    as(SUPERVISOR2);
    expect(await returnDecideAction({ return_id, decision: "rejected", note: "القطعة مركّبة ومستعملة" })).toEqual({ ok: true, status: "rejected" });
    const row = await t.query<{ status: string; decision_note: string }>("select status, decision_note from public.returns where id = $1", [return_id]);
    expect(row[0]).toEqual({ status: "rejected", decision_note: "القطعة مركّبة ومستعملة" });
  });
});
