/**
 * إصلاحات التحقق الخصمي (ترحيل 20261222110000_verification_fixes.sql، القرارات 369 و370 و371):
 * 1) الإرجاع يتقدم من «بانتظار القرار» بدوال بصلاحياتها: القرار بالاعتماد، والاسترداد بالاسترداد، والعدول
 *    والتعويض بلا إرجاع والمرفوضة بالفحص للقائد وحده (الملحق ب 5.7 و6.2).
 * 2) رقم العملية يُقارن بمفتاحه المطبَّع، والحرف غير المرئي ليس مرجعاً.
 * 3) قفل الدخول لا يفرّق بين اسم موجود وغير موجود.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStaff, createTestDb, type Actor, type TestDb } from "./harness";
import { createTeam, errorOf, newCustomer, setGeneralPrice, submitPartOrder, type Team } from "./fixtures";

let t: TestDb;
let team: Team;
/** مشرف يملك الاعتماد والشحن والاسترداد */
let refunder: { id: string; actor: Actor };
const SERVICE: Actor = { role: "service_role" };

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
  refunder = await createStaff(t, "vf-refunder", "supervisor", ["approve", "ship", "refund", "confirm_payment"]);
  await setGeneralPrice(t, team.leader.actor, "part", "starter", "agency", 45000);
}, 90_000);

afterAll(async () => {
  await t?.close();
});

type ReturnRow = {
  id: string;
  status: string;
  refund_amount: number | null;
  shipping_borne_by: string | null;
  decision_note: string | null;
  decided_by: string | null;
  decided_at: string | null;
  receipt_number: string;
};

/** طلب قطعة مسلَّم ومدفوع 450 ر.س، وعليه طلب إرجاع من العميل بالنوع المطلوب */
async function deliveredReturn(type: "withdrawal" | "our_error" | "warranty" = "our_error") {
  const customer = await newCustomer(t);
  const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
  await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
  await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'cash', 45000)", [req.id]);
  for (const [from, to] of [["paid", "prep"], ["prep", "ready"], ["ready", "delivered"]]) {
    await t.run(team.supervisor.actor, "select public.transition_request($1, $2, $3)", [req.id, from, to]);
  }
  const item = await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [req.id]);
  const body: Record<string, unknown> = { type, items: [{ request_item_id: item[0].id, quantity: 1 }] };
  if (type !== "withdrawal") body.reason = "القطعة غير المطلوبة";
  const ret = await t.run<ReturnRow>(customer.actor, "select * from public.submit_return($1, $2::jsonb)", [req.id, JSON.stringify(body)]);
  return { customer, req, ret: ret[0] };
}

const returnRow = async (id: string) => (await t.query<ReturnRow>("select * from public.returns where id = $1", [id]))[0];
const paymentStatus = async (id: string) => (await t.query<{ payment_status: string }>("select payment_status from public.requests where id = $1", [id]))[0].payment_status;
const attention = async (id: string) => (await t.query<{ needs_attention: string | null }>("select needs_attention from public.requests where id = $1", [id]))[0].needs_attention;

describe("قرار الإرجاع", () => {
  it("الدوال للموظف بجلسته، لا للزائر", async () => {
    for (const signature of ["return_decide(uuid, text, text, text)", "return_refund(uuid, integer, text, text, text)"]) {
      const rows = await t.query<{ anon: boolean; auth: boolean; service: boolean }>(
        `select has_function_privilege('anon', $1, 'execute') as anon,
                has_function_privilege('authenticated', $1, 'execute') as auth,
                has_function_privilege('service_role', $1, 'execute') as service`,
        [`public.${signature}`],
      );
      expect(rows[0], signature).toEqual({ anon: false, auth: true, service: true });
    }
  });

  it("الموافقة بصلاحية الاعتماد: العميل ومشرف بلا صلاحية يُرفضان، والطلب يخرج من «بانتظار القرار»", async () => {
    const { customer, ret } = await deliveredReturn();
    expect(ret.status).toBe("submitted");
    for (const actor of [customer.actor, team.viewer.actor]) {
      const denied = await errorOf(t.run(actor, "select public.return_decide($1, 'approved')", [ret.id]));
      expect(denied).toMatchObject({ message: "forbidden", code: "42501" });
    }
    const rows = await t.run<ReturnRow>(team.supervisor.actor, "select * from public.return_decide($1, 'approved', $2)", [ret.id, "  أرسلها مع نقل المدن  "]);
    expect(rows[0]).toMatchObject({ status: "approved", decision_note: "أرسلها مع نقل المدن", decided_by: team.supervisor.id });
    expect(rows[0].decided_at).not.toBeNull();
    // القرار مرة واحدة: لا موافقة ولا رفض بعدها
    const again = await errorOf(t.run(team.supervisor.actor, "select public.return_decide($1, 'rejected', 'سبب')", [ret.id]));
    expect(again).toMatchObject({ message: "stage_mismatch", detail: "approved" });
    // العميل يقرأ القرار ونصه في صفه
    const mine = await t.run<ReturnRow>(customer.actor, "select status, decision_note from public.returns where id = $1", [ret.id]);
    expect(mine[0]).toMatchObject({ status: "approved", decision_note: "أرسلها مع نقل المدن" });
    // وحدث في سجل الطلب
    const events = await t.query<{ data: { return_status?: string } }>(
      "select data from public.request_events where request_id = (select request_id from public.returns where id = $1) and data ? 'return_status'",
      [ret.id],
    );
    expect(events.map((e) => e.data.return_status)).toEqual(["approved"]);
  });

  it("الرفض بسبب مكتوب يقرؤه العميل، وهو نهائي", async () => {
    const { ret } = await deliveredReturn();
    for (const note of [null, "", "   "]) {
      const missing = await errorOf(t.run(team.supervisor.actor, "select public.return_decide($1, 'rejected', $2)", [ret.id, note]));
      expect(missing.message).toBe("reason_required");
    }
    const rows = await t.run<ReturnRow>(team.supervisor.actor, "select * from public.return_decide($1, 'rejected', 'القطعة مركّبة ومستعملة')", [ret.id]);
    expect(rows[0]).toMatchObject({ status: "rejected", decision_note: "القطعة مركّبة ومستعملة" });
    for (const sql of ["select public.return_decide($1, 'approved')", "select public.return_decide($1, 'closed', 'سبب')", "select public.return_progress($1, '{\"status\":\"received\"}')"]) {
      expect((await errorOf(t.run(team.leader.actor, sql, [ret.id]))).message).toBe("stage_mismatch");
    }
    expect((await errorOf(t.run(team.leader.actor, "select public.return_refund($1, 1000)", [ret.id]))).message).toBe("stage_mismatch");
  });

  it("قيم خاطئة تُرفض: قرار غير معروف، ومن يتحمل الشحن، وملاحظة أطول من 500", async () => {
    const { ret } = await deliveredReturn();
    expect((await errorOf(t.run(team.supervisor.actor, "select public.return_decide($1, 'refunded', 'x')", [ret.id]))).message).toBe("invalid_entry");
    expect((await errorOf(t.run(team.supervisor.actor, "select public.return_decide($1, null)", [ret.id]))).message).toBe("invalid_entry");
    expect((await errorOf(t.run(team.supervisor.actor, "select public.return_decide($1, 'approved', null, 'someone')", [ret.id]))).message).toBe("invalid_entry");
    expect((await errorOf(t.run(team.supervisor.actor, "select public.return_decide($1, 'approved', $2)", [ret.id, "ن".repeat(501)]))).message).toBe("invalid_entry");
    expect((await errorOf(t.run(team.supervisor.actor, "select public.return_decide($1, 'approved')", ["00000000-0000-4000-8000-000000000000"]))).message).toBe("not_found");
    expect((await returnRow(ret.id)).status).toBe("submitted");
  });

  it("علامة «تحتاج تدخل» التي فتحها الإرجاع: تبقى بعد الموافقة، وتُمسح بالرفض، ولا تمسح علامة غيرها", async () => {
    const a = await deliveredReturn();
    expect(await attention(a.req.id)).toBe("return_our_error");
    await t.run(team.supervisor.actor, "select public.return_decide($1, 'approved')", [a.ret.id]);
    expect(await attention(a.req.id)).toBe("return_our_error");

    const b = await deliveredReturn();
    await t.run(team.supervisor.actor, "select public.return_decide($1, 'rejected', 'خارج المدة')", [b.ret.id]);
    expect(await attention(b.req.id)).toBeNull();

    // علامة ليست من الإرجاع لا تُمس
    const c = await deliveredReturn();
    await t.query("update public.requests set needs_attention = 'shipment_lost' where id = $1", [c.req.id]);
    await t.run(team.supervisor.actor, "select public.return_decide($1, 'rejected', 'خارج المدة')", [c.ret.id]);
    expect(await attention(c.req.id)).toBe("shipment_lost");
  });

  it("الإغلاق بلا استرداد: بعد الموافقة فقط وبسبب، ولا يسجّل أي مبلغ", async () => {
    const { req, ret } = await deliveredReturn();
    expect((await errorOf(t.run(team.supervisor.actor, "select public.return_decide($1, 'closed', 'سبب')", [ret.id]))).message).toBe("stage_mismatch");
    await t.run(team.supervisor.actor, "select public.return_decide($1, 'approved')", [ret.id]);
    expect((await errorOf(t.run(team.supervisor.actor, "select public.return_decide($1, 'closed')", [ret.id]))).message).toBe("reason_required");
    const rows = await t.run<ReturnRow>(team.supervisor.actor, "select * from public.return_decide($1, 'closed', 'أُعيد شحن القطعة الصحيحة')", [ret.id]);
    expect(rows[0]).toMatchObject({ status: "closed", refund_amount: null, decision_note: "أُعيد شحن القطعة الصحيحة" });
    expect(await paymentStatus(req.id)).toBe("paid");
    expect(await attention(req.id)).toBeNull();
  });
});

describe("استرداد الإرجاع", () => {
  it("بعد الفحص بصلاحية الاسترداد: يسجّل الاسترداد على الطلب وينقل الإرجاع إلى «تم الاسترداد»", async () => {
    const { req, ret } = await deliveredReturn("our_error");
    await t.run(refunder.actor, "select public.return_decide($1, 'approved')", [ret.id]);
    // قبل الفحص: التعويض بلا إرجاع للقائد وحده
    const early = await errorOf(t.run(refunder.actor, "select public.return_refund($1, 45000)", [ret.id]));
    expect(early).toMatchObject({ message: "leader_only", detail: "refund_without_return" });
    await t.run(refunder.actor, "select public.return_progress($1, $2::jsonb)", [ret.id, JSON.stringify({ status: "received" })]);
    await t.run(refunder.actor, "select public.return_progress($1, $2::jsonb)", [
      ret.id,
      JSON.stringify({ status: "inspected", inspection_result: "restock", shipping_borne_by: "centre" }),
    ]);
    // مشرف بلا صلاحية الاسترداد يُرفض حتى بعد الفحص
    const denied = await errorOf(t.run(team.supervisor.actor, "select public.return_refund($1, 45000)", [ret.id]));
    expect(denied).toMatchObject({ message: "forbidden", detail: "refund" });
    // أكبر من المدفوع يُرفض، والإرجاع يبقى بحالته
    expect((await errorOf(t.run(refunder.actor, "select public.return_refund($1, 45001)", [ret.id]))).message).toBe("refund_exceeds_paid");
    expect((await returnRow(ret.id)).status).toBe("inspected");

    const rows = await t.run<ReturnRow>(refunder.actor, "select * from public.return_refund($1, 45000)", [ret.id]);
    expect(rows[0]).toMatchObject({ status: "refunded", refund_amount: 45000, shipping_borne_by: "centre" });
    expect(await paymentStatus(req.id)).toBe("refunded");
    const pay = await t.query<{ kind: string; amount: number; note: string; actor: string }>(
      "select kind, amount, note, actor from public.payments where request_id = $1 and kind = 'refund'",
      [req.id],
    );
    expect(pay).toEqual([{ kind: "refund", amount: 45000, note: `إرجاع ${ret.receipt_number}`, actor: refunder.id }]);
    expect(await attention(req.id)).toBeNull();
    // لا استرداد ثانٍ ولا إغلاق بعدها
    expect((await errorOf(t.run(team.leader.actor, "select public.return_refund($1, 100)", [ret.id]))).message).toBe("stage_mismatch");
    expect((await errorOf(t.run(team.leader.actor, "select public.return_decide($1, 'closed', 'سبب')", [ret.id]))).message).toBe("stage_mismatch");
  });

  it("العدول: مبلغه ومن يتحمل شحنه للقائد وحده", async () => {
    const { req, ret } = await deliveredReturn("withdrawal");
    // غير القائد لا يحدد من يتحمل شحن العدول عند الموافقة، ويوافق بدونه
    const borne = await errorOf(t.run(refunder.actor, "select public.return_decide($1, 'approved', null, 'customer')", [ret.id]));
    expect(borne).toMatchObject({ message: "leader_only", detail: "shipping_borne_by" });
    await t.run(refunder.actor, "select public.return_decide($1, 'approved')", [ret.id]);
    // ولا عند الفحص، والفحص يُسجَّل بدونه
    const atInspect = await errorOf(
      t.run(refunder.actor, "select public.return_progress($1, $2::jsonb)", [ret.id, JSON.stringify({ status: "inspected", inspection_result: "restock", shipping_borne_by: "centre" })]),
    );
    expect(atInspect).toMatchObject({ message: "leader_only", detail: "shipping_borne_by" });
    await t.run(refunder.actor, "select public.return_progress($1, $2::jsonb)", [ret.id, JSON.stringify({ status: "inspected", inspection_result: "restock" })]);
    expect(await returnRow(ret.id)).toMatchObject({ status: "inspected", shipping_borne_by: null });
    // صاحب صلاحية الاسترداد لا يسترد العدول
    const refund = await errorOf(t.run(refunder.actor, "select public.return_refund($1, 45000)", [ret.id]));
    expect(refund).toMatchObject({ message: "leader_only", detail: "withdrawal" });
    // القائد يقرر المبلغ (جزئي هنا) ومن يتحمل الشحن
    const rows = await t.run<ReturnRow>(team.leader.actor, "select * from public.return_refund($1, 40000, 'cash', null, 'customer')", [ret.id]);
    expect(rows[0]).toMatchObject({ status: "refunded", refund_amount: 40000, shipping_borne_by: "customer" });
    expect(await paymentStatus(req.id)).toBe("partially_refunded");
  });

  it("غير العدول: الفحص يشترط من يتحمل الشحن كما كان، والمرفوضة بالفحص استردادها للقائد", async () => {
    const { ret } = await deliveredReturn("warranty");
    await t.run(refunder.actor, "select public.return_decide($1, 'approved')", [ret.id]);
    const noBorne = await errorOf(t.run(refunder.actor, "select public.return_progress($1, $2::jsonb)", [ret.id, JSON.stringify({ status: "inspected", inspection_result: "installed_reject" })]));
    expect(noBorne).toMatchObject({ message: "invalid_entry", detail: "inspection" });
    await t.run(refunder.actor, "select public.return_progress($1, $2::jsonb)", [
      ret.id,
      JSON.stringify({ status: "inspected", inspection_result: "installed_reject", shipping_borne_by: "customer" }),
    ]);
    const rejected = await errorOf(t.run(refunder.actor, "select public.return_refund($1, 45000)", [ret.id]));
    expect(rejected).toMatchObject({ message: "leader_only", detail: "installed_reject" });
    // القائد يصحح نتيجة الفحص، وبعدها يسترد صاحب الصلاحية. غير القائد لا يغيّر من يتحمل الشحن عند الاسترداد
    await t.run(team.leader.actor, "select public.return_progress($1, $2::jsonb)", [ret.id, JSON.stringify({ inspection_result: "restock" })]);
    const change = await errorOf(t.run(refunder.actor, "select public.return_refund($1, 45000, 'cash', null, 'centre')", [ret.id]));
    expect(change).toMatchObject({ message: "leader_only", detail: "shipping_borne_by" });
    const rows = await t.run<ReturnRow>(refunder.actor, "select * from public.return_refund($1, 45000, 'cash', null, 'customer')", [ret.id]);
    expect(rows[0]).toMatchObject({ status: "refunded", shipping_borne_by: "customer" });
  });

  it("الفحص المسجَّل لا يغيّره غير القائد: لا نتيجته ولا من يتحمل الشحن، ولا يرجع «وصلت القطعة»", async () => {
    const { ret } = await deliveredReturn("warranty");
    const progress = (actor: Actor, data: Record<string, unknown>) => t.run<ReturnRow>(actor, "select * from public.return_progress($1, $2::jsonb)", [ret.id, JSON.stringify(data)]);
    await t.run(refunder.actor, "select public.return_decide($1, 'approved')", [ret.id]);
    // قبل تسجيل الفحص: الاستلام ثم الفحص لصاحب الشحن، ويصحح ما كتبه
    await progress(refunder.actor, { status: "received" });
    await progress(refunder.actor, { shipping_borne_by: "centre" });
    await progress(refunder.actor, { status: "inspected", inspection_result: "installed_reject", shipping_borne_by: "customer" });

    // الطريق الذي كان يتخطى قيد القائد: يبدّل النتيجة أو من يتحمل الشحن بلا حالة، ثم يسترد
    for (const data of [
      { inspection_result: "restock" },
      { status: "inspected", inspection_result: "restock" },
      { shipping_borne_by: "centre" },
      { status: "inspected", inspection_result: "installed_reject", shipping_borne_by: "centre" },
    ]) {
      const err = await errorOf(progress(refunder.actor, data));
      expect(err, JSON.stringify(data)).toMatchObject({ message: "leader_only", detail: "inspection" });
    }
    // ولا بالرجوع إلى «وصلت القطعة» ثم فحص جديد، حتى للقائد
    for (const actor of [refunder.actor, team.leader.actor]) {
      expect(await errorOf(progress(actor, { status: "received" }))).toMatchObject({ message: "stage_mismatch", detail: "inspected" });
    }
    expect(await t.query("select status, inspection_result, shipping_borne_by from public.returns where id = $1", [ret.id])).toEqual([
      { status: "inspected", inspection_result: "installed_reject", shipping_borne_by: "customer" },
    ]);
    expect(await errorOf(t.run(refunder.actor, "select public.return_refund($1, 45000)", [ret.id]))).toMatchObject({ message: "leader_only", detail: "installed_reject" });

    // القيم نفسها ومصير القطعة مقبولة من صاحب الشحن بعد الفحص
    await progress(refunder.actor, { status: "inspected", inspection_result: "installed_reject", shipping_borne_by: "customer", part_fate: "ترجع للعميل" });
    expect(await t.query("select part_fate from public.returns where id = $1", [ret.id])).toEqual([{ part_fate: "ترجع للعميل" }]);
    // والقائد يصحح النتيجة ومن يتحمل الشحن
    const fixed = await progress(team.leader.actor, { inspection_result: "supplier_claim", shipping_borne_by: "centre" });
    expect(fixed[0]).toMatchObject({ status: "inspected", shipping_borne_by: "centre" });
    expect(await t.query("select inspection_result from public.returns where id = $1", [ret.id])).toEqual([{ inspection_result: "supplier_claim" }]);
  });

  it("تعويض بلا إرجاع: القائد يسترد قبل وصول القطعة", async () => {
    const { req, ret } = await deliveredReturn("our_error");
    await t.run(team.supervisor.actor, "select public.return_decide($1, 'approved')", [ret.id]);
    const rows = await t.run<ReturnRow>(team.leader.actor, "select * from public.return_refund($1, 45000)", [ret.id]);
    expect(rows[0]).toMatchObject({ status: "refunded", refund_amount: 45000 });
    expect(await paymentStatus(req.id)).toBe("refunded");
  });

  it("الكتابة المباشرة ما زالت مغلقة على الأعمدة الجديدة", async () => {
    const { customer, ret } = await deliveredReturn();
    for (const actor of [team.supervisor.actor, team.leader.actor, customer.actor]) {
      const err = await errorOf(t.run(actor, "update public.returns set decision_note = 'x', decided_at = now() where id = $1", [ret.id]));
      expect(err.message).toMatch(/permission denied/);
    }
  });
});

describe("رقم العملية", () => {
  async function awaitingPayment() {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
    return req;
  }

  it("المفتاح المطبَّع: بلا مسافات ولا حروف غير مرئية، بحروف كبيرة وأرقام لاتينية", async () => {
    const key = async (value: string | null) => (await t.query<{ k: string | null }>("select public.payment_reference_key($1) as k", [value]))[0].k;
    expect(await key("ref-1")).toBe("REF-1");
    expect(await key("  Ref -\u200b1\u200f ")).toBe("REF-1");
    expect(await key("رقم ١٢٣٤")).toBe("رقم1234");
    expect(await key("۴۵۶")).toBe("456");
    expect(await key("\u200b\u200d\ufeff")).toBeNull();
    expect(await key(null)).toBeNull();
    // مسافات وحروف لا يراها صنفا [:space:] و[:cntrl:] في إعداد C للقاعدة: مكتوبة بأرقامها في الدالة
    expect(await key("Ref\u00a0-\u202f7781\u3000")).toBe("REF-7781");
    expect(await key("\u2009Ref\u2028-\u00857781\ufe0f\u2066")).toBe("REF-7781");
    expect(await key("\u00a0\u3000\u205f")).toBeNull();
    // الشرطة والشرطة السفلية جزء من الرقم: لا تُحذفان
    expect(await key("ref_7781")).toBe("REF_7781");
    expect(await key("ref7781")).not.toBe(await key("ref-7781"));
  });

  it("الرقم نفسه بحالة حروف أخرى أو بحرف غير مرئي أو بأرقام عربية مكرر", async () => {
    const first = await awaitingPayment();
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 45000, 'Ref-7781')", [first.id]);
    const variants = ["ref-7781", "REF-7781", " Ref-7781 ", "Ref-\u200b7781", "Ref-٧٧٨١", "Ref -7781", "Ref-7781\u00a0", "Ref\u202f-7781", "\u3000Ref-77\u200981", "Ref-7781\ufe0f"];
    for (const variant of variants) {
      const next = await awaitingPayment();
      const err = await errorOf(t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 45000, $2)", [next.id, variant]));
      expect(err, variant).toMatchObject({ message: "duplicate_reference" });
    }
    // رقم مختلف فعلاً يمر
    const other = await awaitingPayment();
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 45000, 'Ref-7782')", [other.id]);
  });

  it("مرجع كله حروف غير مرئية ليس مرجعاً لرابط الدفع، والمحفوظ بلا حروف غير مرئية", async () => {
    const req = await awaitingPayment();
    const empty = await errorOf(t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 45000, $2)", [req.id, "\u200b\u200d"]));
    expect(empty.message).toBe("reference_required");
    // مسافات غير منكسرة وحدها ليست مرجعاً أيضاً
    const spaces = await errorOf(t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 45000, $2)", [req.id, "\u00a0\u202f\u3000"]));
    expect(spaces.message).toBe("reference_required");
    // المحفوظ: بلا حروف لا تُرى، وبلا فراغ في الطرفين، والفراغ الذي كتبه المشرف في الوسط باقٍ
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 45000, $2)", [req.id, "\u00a0\u200bAB\u200d-9 77\ufeff\u3000 "]);
    const saved = await t.query<{ reference: string }>("select reference from public.payments where request_id = $1", [req.id]);
    expect(saved[0].reference).toBe("AB-9 77");
  });
});

describe("قفل الدخول لا يكشف اسم المستخدم", () => {
  const failed = async (username: string) =>
    (await t.run<{ s: { locked_until: string | null } }>(SERVICE, "select public.staff_login_failed($1, 'agent', '10.0.0.1') as s", [username]))[0].s.locked_until;
  const status = async (username: string) =>
    (await t.run<{ s: { locked_until: string | null } }>(SERVICE, "select public.staff_login_status($1) as s", [username]))[0].s.locked_until;

  it("اسم بلا حساب يُقفل بعد 5 محاولات مثل الاسم الموجود تماماً", async () => {
    const real = await createStaff(t, "vf-real-user", "supervisor", []);
    const trace: Record<string, (string | null)[]> = { real: [], ghost: [] };
    for (let i = 0; i < 5; i += 1) {
      trace.real.push(await failed("vf-real-user"));
      trace.ghost.push(await failed("vf-ghost-user"));
    }
    // الأربع الأولى بلا قفل، والخامسة تقفل في الحالتين
    expect(trace.real.map((v) => v !== null)).toEqual([false, false, false, false, true]);
    expect(trace.ghost.map((v) => v !== null)).toEqual([false, false, false, false, true]);
    expect(await status("vf-real-user")).not.toBeNull();
    expect(await status("vf-ghost-user")).not.toBeNull();
    // مدة القفل واحدة: 15 دقيقة من المحاولة الخامسة
    const span = (iso: string | null) => Math.round((Date.parse(iso ?? "") - Date.now()) / 60000);
    expect(span(await status("vf-ghost-user"))).toBeGreaterThanOrEqual(14);
    expect(span(await status("vf-ghost-user"))).toBeLessThanOrEqual(15);
    expect(span(await status("vf-real-user"))).toBe(span(await status("vf-ghost-user")));
    // الحساب الحقيقي يُقفل في صفه، والوهمي في جدوله، ولا صف موظف له
    const row = await t.query<{ failed_attempts: number }>("select failed_attempts from public.staff where id = $1", [real.id]);
    expect(row[0].failed_attempts).toBe(5);
    const ghost = await t.query<{ failed_attempts: number }>("select failed_attempts from public.staff_login_locks where username = 'vf-ghost-user'");
    expect(ghost[0].failed_attempts).toBe(5);
  });

  it("بعد انتهاء القفل يبدأ العدّ من جديد، والاسم الذي ليس بصيغة اسم مستخدم لا يُحفظ", async () => {
    for (let i = 0; i < 5; i += 1) await failed("vf-expired");
    await t.query("update public.staff_login_locks set locked_until = now() - interval '1 minute' where username = 'vf-expired'");
    expect(await status("vf-expired")).toBeNull();
    expect(await failed("vf-expired")).toBeNull();
    const row = await t.query<{ failed_attempts: number; locked_until: string | null }>("select failed_attempts, locked_until from public.staff_login_locks where username = 'vf-expired'");
    expect(row[0]).toEqual({ failed_attempts: 1, locked_until: null });

    for (const name of ["x", "has space", "UPPER'; drop table staff; --", "ن".repeat(10), "a".repeat(33)]) {
      for (let i = 0; i < 6; i += 1) expect(await failed(name)).toBeNull();
    }
    const stored = await t.query<{ username: string }>("select username from public.staff_login_locks order by username");
    expect(stored.every((r) => /^[a-z0-9._-]{3,32}$/.test(r.username))).toBe(true);
  });

  it("حساب أُنشئ بعد محاولات على اسمه: قفل الجدول الجانبي لا يلحقه", async () => {
    for (let i = 0; i < 5; i += 1) await failed("vf-later");
    expect(await status("vf-later")).not.toBeNull();
    await createStaff(t, "vf-later", "supervisor", []);
    expect(await status("vf-later")).toBeNull();
  });

  it("الجدول الجانبي للخادم وحده: لا يقرؤه زائر ولا موظف ولا القائد", async () => {
    for (const actor of [{ role: "anon" } as Actor, team.supervisor.actor, team.leader.actor]) {
      const err = await errorOf(t.run(actor, "select * from public.staff_login_locks"));
      expect(err.message).toMatch(/permission denied/);
    }
  });
});
