/**
 * الفواتير والضريبة والوثائق والتقييم والإرجاع (البرومت القرارات 12 و14، و§5.8، ومعايير القبول §8):
 * ترقيم بلا فجوات، ونوع الفاتورة من إعداد الضريبة بتاريخ السريان، ورمز QR مطابق لنسخة TS، والجوال مموّه،
 * ووثيقة الصيانة لما عُمل في المركز فقط، والتقييم لمرة واحدة، والإرجاع خلال مدته.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decodeZatcaQrTlv, zatcaQrTlv } from "@/lib/domain/vat";
import { createTestDb, type TestDb } from "./harness";
import { CONSENT, createTeam, errorOf, idempotencyKey, newCustomer, setGeneralPrice, submitPartOrder, type Team } from "./fixtures";

let t: TestDb;
let team: Team;

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
  await setGeneralPrice(t, team.leader.actor, "part", "starter", "agency", 115000);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

/** طلب قطعة مدفوع جاهز للفاتورة */
async function paidRequest(fulfillment: "pickup" | "fit" = "pickup") {
  const customer = await newCustomer(t);
  const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment });
  await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
  await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'cash', 115000)", [req.id]);
  return { customer, req };
}

async function setVat(value: Record<string, unknown>) {
  await t.query("update public.settings set value = $1::jsonb where key = 'vat'", [JSON.stringify(value)]);
}

describe("الترقيم", () => {
  it("فاتورتان متتاليتان برقمين متتاليين، وإصدار فاشل لا يترك فجوة", async () => {
    const a = await paidRequest();
    const b = await paidRequest();
    const c = await paidRequest();
    const first = await t.run<{ number: number }>(team.supervisor.actor, "select number from public.issue_invoice($1)", [a.req.id]);
    // معاملة إصدار تفشل بعد أخذ الرقم ← يرجع الرقم
    await errorOf(
      t.as(team.supervisor.actor, async (q) => {
        await q("select public.issue_invoice($1)", [b.req.id]);
        throw new Error("فشل بعد الإصدار");
      }),
    );
    const second = await t.run<{ number: number }>(team.supervisor.actor, "select number from public.issue_invoice($1)", [c.req.id]);
    expect(Number(second[0].number)).toBe(Number(first[0].number) + 1);
    // نفس الطلب يرجع فاتورته نفسها
    const again = await t.run<{ number: number }>(team.supervisor.actor, "select number from public.issue_invoice($1)", [a.req.id]);
    expect(again[0].number).toBe(first[0].number);
  });

  it("طلب غير مدفوع لا يُفوتر", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const err = await errorOf(t.run(team.supervisor.actor, "select public.issue_invoice($1)", [req.id]));
    expect(err.message).toBe("not_paid");
  });
});

describe("الضريبة (القرار 14)", () => {
  it("في التجربة «فاتورة مبيعات» عليها «تجربة» بلا ضريبة ولا رمز QR", async () => {
    const { req } = await paidRequest();
    const inv = await t.run<{ type: string; is_trial: boolean; vat_amount: number; total: number; qr_payload: string | null; seller: { vat_number: string | null } }>(
      team.supervisor.actor,
      "select * from public.issue_invoice($1)",
      [req.id],
    );
    expect(inv[0]).toMatchObject({ type: "sales", is_trial: true, vat_amount: 0, total: 115000, qr_payload: null });
    expect(inv[0].seller.vat_number).toBeNull();
  });

  it("«مسجّل»: فاتورة ضريبية مبسطة بالضريبة من داخل السعر ورمز QR مطابق لنسخة TS", async () => {
    await setVat({ mode: "registered", vat_number: "300000000000003", deregistration_effective_date: null });
    try {
      const { req } = await paidRequest();
      const inv = await t.run<{ id: string; type: string; vat_amount: number; total: number; qr_payload: string; issued_at: string; seller: { name: string; vat_number: string } }>(
        team.supervisor.actor,
        "select * from public.issue_invoice($1)",
        [req.id],
      );
      const row = inv[0];
      expect(row.type).toBe("simplified_tax");
      expect(row.total).toBe(115000);
      expect(row.vat_amount).toBe(15000);
      expect(row.seller.vat_number).toBe("300000000000003");
      const expected = zatcaQrTlv({ seller: row.seller.name, vatNumber: "300000000000003", at: row.issued_at, total: 115000, vat: 15000 });
      expect(row.qr_payload).toBe(expected);
      expect(decodeZatcaQrTlv(row.qr_payload).map((f) => f.tag)).toEqual([1, 2, 3, 4, 5]);
    } finally {
      await setVat({ mode: "unregistered", vat_number: null, deregistration_effective_date: null });
    }
  });

  it("تاريخ سريان الإلغاء يغيّر نوع الفواتير الجديدة فقط، والقديمة كما صدرت، والإشعار الدائن بنوع أصله، وسعر العميل لا يتغير", async () => {
    await setVat({ mode: "registered", vat_number: "300000000000003", deregistration_effective_date: null });
    try {
      const before = await paidRequest();
      const old = await t.run<{ id: string; type: string; total: number }>(team.supervisor.actor, "select id, type, total from public.issue_invoice($1)", [before.req.id]);
      expect(old[0].type).toBe("simplified_tax");

      const today = await t.query<{ d: string }>("select to_char(public.riyadh_date(), 'YYYY-MM-DD') as d");
      await setVat({ mode: "registered", vat_number: "300000000000003", deregistration_effective_date: today[0].d });
      const after = await paidRequest();
      const fresh = await t.run<{ type: string; total: number; vat_amount: number; seller: { vat_number: string | null } }>(
        team.supervisor.actor,
        "select * from public.issue_invoice($1)",
        [after.req.id],
      );
      expect(fresh[0]).toMatchObject({ type: "sales", total: 115000, vat_amount: 0 });
      expect(fresh[0].seller.vat_number).toBeNull();

      const unchanged = await t.query<{ type: string; total: number }>("select type, total from public.invoices where id = $1", [old[0].id]);
      expect(unchanged[0]).toEqual({ type: "simplified_tax", total: 115000 });
      const note = await t.run<{ kind: string; type: string }>(team.leader.actor, "select kind, type from public.issue_credit_note($1, 'تصحيح')", [old[0].id]);
      expect(note[0]).toEqual({ kind: "credit_note", type: "simplified_tax" });
    } finally {
      await setVat({ mode: "unregistered", vat_number: null, deregistration_effective_date: null });
    }
  });
});

describe("صفحة الفاتورة العامة", () => {
  it("الرمز يعيد حقول الفاتورة والجوال مموّهاً، وإبطاله يوقف الرابط القديم", async () => {
    const { req, customer } = await paidRequest();
    const inv = await t.run<{ id: string; token: string }>(team.supervisor.actor, "select id, token from public.issue_invoice($1)", [req.id]);
    const page = await t.run<{ p: { request_code: string; buyer: { phone: string }; lines: { label: string; warranty_months: number | null }[] } }>(
      { role: "anon" },
      "select public.token_invoice($1) as p",
      [inv[0].token],
    );
    const phone = (customer.actor as { phone: string }).phone.slice(-3);
    expect(page[0].p.request_code).toBe(req.code);
    expect(page[0].p.buyer.phone).toBe(`•••••••${phone}`);
    expect(page[0].p.lines[0]).toHaveProperty("warranty_months");
    // الزائر لا يقرأ جدول الفواتير
    const direct = await errorOf(t.run({ role: "anon" }, "select * from public.invoices"));
    expect(direct.message).toMatch(/permission denied/);

    await t.run(team.supervisor.actor, "select public.revoke_invoice_token($1)", [inv[0].id]);
    const gone = await t.run<{ p: unknown }>({ role: "anon" }, "select public.token_invoice($1) as p", [inv[0].token]);
    expect(gone[0].p).toBeNull();
  });
});

describe("وثيقة الصيانة والتقييم والإرجاع", () => {
  async function deliveredBooking() {
    const customer = await newCustomer(t);
    const date = await t.query<{ d: string }>(
      `select to_char(d, 'YYYY-MM-DD') as d from generate_series(public.riyadh_date() + 2, public.riyadh_date() + 9, interval '1 day') as d
       where extract(dow from d) <> 5 limit 1`,
    );
    await setGeneralPrice(t, team.leader.actor, "labor", "electrical-check", null, 15000);
    const rows = await t.run<{ id: string; code: string }>(customer.actor, "select id, code from public.submit_order($1::jsonb)", [
      JSON.stringify({
        idempotency_key: idempotencyKey(),
        kind: "booking",
        service_key: "electrical-check",
        service_label: "فحص كهرباء وكمبيوتر",
        services: [{ service_slug: "electrical-check", label: "فحص كهرباء وكمبيوتر" }],
        slot_date: date[0].d,
        slot_time: "16:30",
        consent: CONSENT,
      }),
    ]);
    const id = rows[0].id;
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'cash')", [id]);
    await t.run(team.supervisor.actor, "update public.requests set kashfiya = $2::jsonb where id = $1", [
      id,
      JSON.stringify({ electrical_readings: [{ label: "جهد الشحن", before: "12.1 V", after: "14.2 V" }] }),
    ]);
    for (const [from, to] of [["confirmed", "prep"], ["prep", "install"], ["install", "ready"], ["ready", "delivered"]]) {
      await t.run(team.supervisor.actor, "select public.transition_request($1, $2, $3)", [id, from, to]);
    }
    return { customer, id, code: rows[0].code };
  }

  it("تتولد عند تسليم الحجز بقراءات الكشفية، و/verify يعمل بالجوال مموّهاً", async () => {
    const { id, code } = await deliveredBooking();
    const doc = await t.query<{ number: string; token: string; electrical_readings: unknown[] }>(
      "select number, token, electrical_readings from public.maintenance_documents where request_id = $1 and status = 'valid'",
      [id],
    );
    expect(doc[0].number).toBe(`TD-K-${code.slice(3)}`);
    expect(doc[0].electrical_readings).toHaveLength(1);
    const page = await t.run<{ p: { number: string; customer_phone_masked: string; customer_phone?: string } }>(
      { role: "anon" },
      "select public.token_document($1) as p",
      [doc[0].token],
    );
    expect(page[0].p.number).toBe(doc[0].number);
    expect(page[0].p.customer_phone_masked).toMatch(/^•+\d{3}$/);
    expect(page[0].p).not.toHaveProperty("customer_phone");
    const sample = await t.run<{ p: { sample: boolean } }>({ role: "anon" }, "select public.token_document('sample') as p");
    expect(sample[0].p.sample).toBe(true);
  });

  it("طلب القطعة المستلمة من المركز يُسلَّم بفاتورة فيها الضمان، بلا وثيقة", async () => {
    const { req } = await paidRequest("pickup");
    for (const [from, to] of [["paid", "prep"], ["prep", "ready"], ["ready", "delivered"]]) {
      await t.run(team.supervisor.actor, "select public.transition_request($1, $2, $3)", [req.id, from, to]);
    }
    const docs = await t.query("select id from public.maintenance_documents where request_id = $1", [req.id]);
    expect(docs).toHaveLength(0);
    const inv = await t.run<{ lines: { warranty_months: number | null }[] }>(team.supervisor.actor, "select lines from public.issue_invoice($1)", [req.id]);
    expect(inv[0].lines[0]).toHaveProperty("warranty_months");
  });

  it("رابط التقييم يعمل مرة واحدة", async () => {
    const { id } = await deliveredBooking();
    const review = await t.query<{ token: string }>("select token from public.reviews where request_id = $1", [id]);
    const page = await t.run<{ p: { used: boolean } }>({ role: "anon" }, "select public.token_review($1) as p", [review[0].token]);
    expect(page[0].p.used).toBe(false);
    await t.run({ role: "anon" }, "select public.submit_review($1, $2::jsonb)", [review[0].token, JSON.stringify({ part_rating: 5, matched: true, comment: "ممتاز" })]);
    const again = await errorOf(
      t.run({ role: "anon" }, "select public.submit_review($1, $2::jsonb)", [review[0].token, JSON.stringify({ part_rating: 1 })]),
    );
    expect(again.message).toBe("review_unavailable");
    const saved = await t.query<{ part_rating: number; matched: boolean; status: string }>("select part_rating, matched, status from public.reviews where request_id = $1", [id]);
    expect(saved[0]).toEqual({ part_rating: 5, matched: true, status: "pending" });
  });

  it("طلب الإرجاع متاح خلال 7 أيام من التسليم بإيصال فوري", async () => {
    const { req, customer } = await paidRequest("pickup");
    for (const [from, to] of [["paid", "prep"], ["prep", "ready"], ["ready", "delivered"]]) {
      await t.run(team.supervisor.actor, "select public.transition_request($1, $2, $3)", [req.id, from, to]);
    }
    const item = await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [req.id]);
    const ret = await t.run<{ receipt_number: string; status: string }>(customer.actor, "select * from public.submit_return($1, $2::jsonb)", [
      req.id,
      JSON.stringify({ type: "withdrawal", items: [{ request_item_id: item[0].id, quantity: 1 }] }),
    ]);
    expect(ret[0].receipt_number).toMatch(/^TD-R-\d{5,}$/);
    expect(ret[0].status).toBe("submitted");

    await t.query("update public.requests set delivered_at = now() - interval '8 days' where id = $1", [req.id]);
    const late = await errorOf(
      t.run(customer.actor, "select public.submit_return($1, $2::jsonb)", [req.id, JSON.stringify({ type: "withdrawal", items: [{ request_item_id: item[0].id }] })]),
    );
    expect(late.message).toBe("return_window_closed");
    const warranty = await t.run<{ type: string }>(customer.actor, "select type from public.submit_return($1, $2::jsonb)", [
      req.id,
      JSON.stringify({ type: "warranty", items: [{ request_item_id: item[0].id }] }),
    ]);
    expect(warranty[0].type).toBe("warranty");
  });

  it("قطعة كهربائية ركّبناها في المركز لا تُرجع بالعدول ولها الضمان فقط", async () => {
    const { req, customer } = await paidRequest("fit");
    for (const [from, to] of [["paid", "prep"], ["prep", "install"], ["install", "ready"], ["ready", "delivered"]]) {
      await t.run(team.supervisor.actor, "select public.transition_request($1, $2, $3)", [req.id, from, to]);
    }
    const item = await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [req.id]);
    const withdrawal = await errorOf(
      t.run(customer.actor, "select public.submit_return($1, $2::jsonb)", [req.id, JSON.stringify({ type: "withdrawal", items: [{ request_item_id: item[0].id }] })]),
    );
    expect(withdrawal.message).toBe("installed_electrical_warranty_only");
    const none = await t.query<{ n: number }>("select count(*)::int as n from public.returns where request_id = $1", [req.id]);
    expect(none[0].n).toBe(0);
    const warranty = await t.run<{ type: string }>(customer.actor, "select type from public.submit_return($1, $2::jsonb)", [
      req.id,
      JSON.stringify({ type: "warranty", items: [{ request_item_id: item[0].id }] }),
    ]);
    expect(warranty[0].type).toBe("warranty");
  });
});
