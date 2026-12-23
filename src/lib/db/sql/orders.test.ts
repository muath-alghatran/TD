/**
 * معايير القبول (البرومت §8) التي تخص الطلب في القاعدة: طلب التسعير، والتوصيل المطفأ، والبطارية، والإرسال
 * المكرر، والانتقالات، والصلاحيات، و«بانتظار بيانات منك»، والعميل يرى طلباته فقط، وفتح الرسالة و«أرسلتها».
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import {
  addAddress,
  CONSENT,
  createTeam,
  errorOf,
  idempotencyKey,
  newCustomer,
  setBox,
  setGeneralPrice,
  setupJazan,
  submitPartOrder,
  type Team,
} from "./fixtures";

const LC_GEN = "toyota-land-cruiser-j200";
const CAMRY_GEN = "toyota-camry-xv70";
const VIN = "JTMHV05J604123456";

let t: TestDb;
let team: Team;

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
  await setupJazan(t);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

async function requestRow(id: string) {
  const rows = await t.query<Record<string, unknown>>("select * from public.requests where id = $1", [id]);
  return rows[0];
}

describe("إرسال الطلب", () => {
  it("يعيد حساب السعر من جدول الأسعار ويولّد رمزاً من العدّاد", async () => {
    await setGeneralPrice(t, team.leader.actor, "part", "starter", "agency", 45000);
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter", quantity: 2 }], fulfillment: "pickup" });
    expect(req.code).toMatch(/^TD-\d{5,}$/);
    expect(req.stage).toBe("requested");
    expect(req.items_subtotal).toBe(90000);
    expect(req.total).toBe(90000);
    const items = await t.query<{ unit_price: number; quantity: number }>(
      "select unit_price, quantity from public.request_items where request_id = $1",
      [req.id],
    );
    expect(items).toEqual([{ unit_price: 45000, quantity: 2 }]);
  });

  it("ضغطتان على «أرسل الطلب» بنفس المفتاح تُنشئان طلباً واحداً", async () => {
    const customer = await newCustomer(t);
    const key = idempotencyKey();
    const a = await submitPartOrder(t, customer, { items: [{ item_ref: "coil" }], fulfillment: "fit", key });
    const b = await submitPartOrder(t, customer, { items: [{ item_ref: "coil" }], fulfillment: "fit", key });
    expect(b.id).toBe(a.id);
    const n = await t.query<{ n: number }>("select count(*)::int as n from public.requests where idempotency_key = $1", [key]);
    expect(n[0].n).toBe(1);
  });

  it("نفس المفتاح من عميل آخر يُرفض", async () => {
    const one = await newCustomer(t);
    const two = await newCustomer(t);
    const key = idempotencyKey();
    await submitPartOrder(t, one, { items: [{ item_ref: "coil" }], fulfillment: "fit", key });
    const err = await errorOf(submitPartOrder(t, two, { items: [{ item_ref: "coil" }], fulfillment: "fit", key }));
    expect(err.message).toBe("idempotency_conflict");
  });

  it("بلا جلسة أو بلا موافقة على الرسائل يُرفض", async () => {
    const anon = await errorOf(t.run({ role: "anon" }, "select public.submit_order($1::jsonb)", [JSON.stringify({ idempotency_key: idempotencyKey() })]));
    expect(anon.message).toMatch(/permission denied/);
    const customer = await newCustomer(t);
    const err = await errorOf(
      t.run(customer.actor, "select public.submit_order($1::jsonb)", [
        JSON.stringify({
          idempotency_key: idempotencyKey(),
          kind: "part",
          items: [{ item_type: "part", item_ref: "coil", grade: "agency", quantity: 1 }],
          fulfillment: "fit",
          consent: { order_messages: false, text: "" },
        }),
      ]),
    );
    expect(err.message).toBe("consent_required");
  });

  it("الحجز بخدمتين و«أخرى» يحمل خدماته وبنود شغل اليد", async () => {
    const customer = await newCustomer(t);
    const date = await t.query<{ d: string }>(
      `select to_char(d, 'YYYY-MM-DD') as d from generate_series(public.riyadh_date() + 2, public.riyadh_date() + 9, interval '1 day') as d
       where extract(dow from d) <> 5 limit 1`,
    );
    const rows = await t.run<{ id: string; stage: string; problem_text: string }>(customer.actor, "select * from public.submit_order($1::jsonb)", [
      JSON.stringify({
        idempotency_key: idempotencyKey(),
        kind: "booking",
        service_key: "alignment",
        service_label: "ميزان أذرعة بالكمبيوتر",
        services: [
          { service_slug: "alignment", label: "ميزان أذرعة بالكمبيوتر" },
          { service_slug: "battery", label: "بطارية" },
          { service_slug: null, label: "أخرى" },
        ],
        problem_text: "صوت طقطقة من الأمام",
        slot_date: date[0].d,
        slot_time: "10:00",
        consent: CONSENT,
      }),
    ]);
    expect(rows[0].stage).toBe("requested");
    const services = await t.query<{ service_slug: string | null; sort: number }>(
      "select service_slug, sort from public.request_services where request_id = $1 order by sort",
      [rows[0].id],
    );
    expect(services.map((s) => s.service_slug)).toEqual(["alignment", "battery", null]);
    const labor = await t.query<{ item_ref: string }>(
      "select item_ref from public.request_items where request_id = $1 and item_type = 'labor' order by sort",
      [rows[0].id],
    );
    expect(labor.map((l) => l.item_ref)).toEqual(["alignment", "battery", "other"]);
  });
});

describe("طلب التسعير", () => {
  it("قطعة بلا سعر لسيارة العميل ← بانتظار تسعير القائد ← سعر لهذه السيارة ← اعتماد، والعميل التالي يرى السعر", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, {
      items: [{ item_ref: "alternator", generation_id: LC_GEN, vehicle_slug: "toyota-land-cruiser" }],
      fulfillment: "fit",
    });
    expect(req.total).toBeNull();
    const open = await t.query<{ id: string; generation_id: string }>(
      "select id, generation_id from public.price_requests where request_id = $1 and status = 'open'",
      [req.id],
    );
    expect(open).toHaveLength(1);
    expect(open[0].generation_id).toBe(LC_GEN);

    // المشرف لا يعتمد طلباً فيه بند بلا سعر
    const blocked = await errorOf(t.run(team.supervisor.actor, "select public.approve_request($1, 'cash', 'hail')", [req.id]));
    expect(blocked.message).toBe("condition_failed");
    expect(blocked.detail).toBe("priced");

    // المشرف لا يسعّر
    const notLeader = await errorOf(
      t.run(team.supervisor.actor, "select public.price_request_resolve($1, 70000, 'generation')", [open[0].id]),
    );
    expect(notLeader.message).toBe("forbidden");

    await t.run(team.leader.actor, "select public.price_request_resolve($1, 70000, 'generation')", [open[0].id]);
    const priced = await requestRow(req.id);
    expect(priced.items_subtotal).toBe(70000);
    expect(priced.total).toBe(70000);

    const approved = await t.run<{ stage: string; amount: number }>(team.supervisor.actor, "select * from public.approve_request($1, 'cash', 'hail')", [req.id]);
    expect(approved[0]).toMatchObject({ stage: "confirmed", amount: 70000 });
    const locked = await t.query<{ price_locked_at: string | null }>("select price_locked_at from public.request_items where request_id = $1", [req.id]);
    expect(locked[0].price_locked_at).not.toBeNull();

    // العميل التالي بنفس الجيل يرى السعر، وجيل آخر لا
    const next = await newCustomer(t);
    const seen = await t.run<{ price: number | null; scope: string | null }>(
      next.actor,
      "select price, scope from public.resolve_price('part', 'alternator', 'agency', $1)",
      [LC_GEN],
    );
    expect(seen[0]).toEqual({ price: 70000, scope: "generation" });
    const other = await t.run<{ price: number | null }>(next.actor, "select price from public.resolve_price('part', 'alternator', 'agency', $1)", [CAMRY_GEN]);
    expect(other[0].price).toBeNull();
    const nextReq = await submitPartOrder(t, next, {
      items: [{ item_ref: "alternator", generation_id: LC_GEN, vehicle_slug: "toyota-land-cruiser" }],
      fulfillment: "fit",
    });
    expect(nextReq.total).toBe(70000);

    // تغيير السعر بعد الاعتماد لا يمس الطلب
    await t.run(team.leader.actor, "select public.set_price('part', 'alternator', 'agency', $1, $2::jsonb)", [LC_GEN, JSON.stringify({ price: 99000 })]);
    const after = await t.query<{ unit_price: number }>("select unit_price from public.request_items where request_id = $1", [req.id]);
    expect(after[0].unit_price).toBe(70000);
  });
});

describe("التوصيل", () => {
  it("طلب توصيل يُرسل مباشرة مع إطفاء الإعداد يُرفض", async () => {
    await setBox(t, "headlamp", { l: 70, w: 40, h: 35, weight_kg: 3 });
    await setGeneralPrice(t, team.leader.actor, "part", "headlamp", "agency", 80000);
    const customer = await newCustomer(t);
    const address = await addAddress(t, customer, "jazan");
    await t.exec("update public.settings set value = 'false' where key = 'city_delivery_enabled'");
    try {
      const err = await errorOf(
        submitPartOrder(t, customer, { items: [{ item_ref: "headlamp" }], fulfillment: "ship", city_id: "jazan", address_id: address, vin: VIN }),
      );
      expect(err.message).toBe("delivery_disabled");
    } finally {
      await t.exec("update public.settings set value = 'true' where key = 'city_delivery_enabled'");
    }
  });

  it("البطارية تمنع التوصيل (المركز فقط)", async () => {
    const customer = await newCustomer(t);
    const address = await addAddress(t, customer, "jazan");
    const err = await errorOf(
      submitPartOrder(t, customer, {
        items: [{ item_ref: "headlamp" }, { item_ref: "battery" }],
        fulfillment: "ship",
        city_id: "jazan",
        address_id: address,
        vin: VIN,
      }),
    );
    expect(err.message).toBe("centre_only");
    expect(err.detail).toBe("battery");
    const quote = await t.run<{ q: { status: string; reason: string; blocked_items: { item_ref: string }[] } }>(
      { role: "anon" },
      "select public.quote_shipping($1::jsonb, 'jazan') as q",
      [JSON.stringify([{ item_ref: "battery", quantity: 1 }])],
    );
    expect(quote[0].q).toMatchObject({ status: "blocked", reason: "centre_only", blocked_items: [{ item_ref: "battery" }] });
  });

  it("مدينة غير مفعّلة ونوع بلا كرتون افتراضي يمنعان التوصيل", async () => {
    const customer = await newCustomer(t);
    const address = await addAddress(t, customer, "tabuk");
    const city = await errorOf(
      submitPartOrder(t, customer, { items: [{ item_ref: "headlamp" }], fulfillment: "ship", city_id: "tabuk", address_id: address, vin: VIN }),
    );
    expect(city.message).toBe("city_inactive");
    const jazan = await addAddress(t, customer, "jazan");
    const box = await errorOf(
      submitPartOrder(t, customer, { items: [{ item_ref: "tail_lamp" }], fulfillment: "ship", city_id: "jazan", address_id: jazan, vin: VIN }),
    );
    expect(box.message).toBe("missing_box");
  });

  it("شمعة لجازان: الوزن المحتسب من حجم الكرتون يحدد الشريحة", async () => {
    const customer = await newCustomer(t);
    const address = await addAddress(t, customer, "jazan");
    const req = await submitPartOrder(t, customer, {
      items: [{ item_ref: "headlamp" }],
      fulfillment: "ship",
      city_id: "jazan",
      address_id: address,
      vin: VIN,
    });
    // 70×40×35 ÷ 5000 = 19.6 كجم ← 20 بخطوة 1 كجم ← شريحة 20 كجم (5000 هللة)
    expect(req.shipping_fee).toBe(5000);
    expect(req.total).toBe(85000);
    expect(req.fee_basis).toMatchObject({ zone_id: "z-south", lane: "parcel", chargeable_kg: 20, status: "ok" });
  });

  it("سلة لجازان بقطعتين: رسم واحد من المنطقة وشريحة الوزن", async () => {
    await setBox(t, "coil", { l: 20, w: 15, h: 10, weight_kg: 1.5 });
    await setGeneralPrice(t, team.leader.actor, "part", "coil", "agency", 12000);
    const customer = await newCustomer(t);
    const address = await addAddress(t, customer, "jazan");
    const req = await submitPartOrder(t, customer, {
      items: [{ item_ref: "headlamp" }, { item_ref: "coil", quantity: 2 }],
      fulfillment: "ship",
      city_id: "jazan",
      address_id: address,
      vin: VIN,
    });
    // كرتون واحد: 98000 + 2×3000 سم³ = 104000 ÷ 5000 = 20.8 ← 21 كجم ← شريحة 30 كجم
    expect(req.shipping_fee).toBe(7000);
    expect(req.items_subtotal).toBe(80000 + 24000);
    expect(req.total).toBe(80000 + 24000 + 7000);
  });

  it("نقص رقم الهيكل: «بانتظار بيانات منك» ثم يكمل العميل فيستأنف", async () => {
    const customer = await newCustomer(t);
    const address = await addAddress(t, customer, "jazan");
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "headlamp" }], fulfillment: "ship", city_id: "jazan", address_id: address });
    expect(req.stage).toBe("awaiting_data");
    expect(req.awaiting_fields).toEqual(["vin"]);
    const row = await requestRow(req.id);
    expect(row.awaiting_since).not.toBeNull();

    const resumed = await t.run<{ stage: string; awaiting_since: string | null; vin: string; paused_ms: number }>(
      customer.actor,
      "select * from public.customer_resume($1, $2::jsonb)",
      [req.id, JSON.stringify({ vin: VIN })],
    );
    expect(resumed[0]).toMatchObject({ stage: "requested", awaiting_since: null, vin: VIN });
    expect(Number(resumed[0].paused_ms)).toBeGreaterThanOrEqual(0);
  });

  it("عنوان ناقص (بلا عنوان مختصر) يضع الطلب «بانتظار بيانات منك»", async () => {
    const customer = await newCustomer(t);
    const rows = await t.run<{ id: string }>(
      customer.actor,
      "insert into public.addresses (customer_id, city_id, recipient_name, recipient_phone) values ($1, 'jazan', 'مستلم', '0500000002') returning id",
      [customer.id],
    );
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "headlamp" }], fulfillment: "ship", city_id: "jazan", address_id: rows[0].id, vin: VIN });
    expect(req.awaiting_fields).toEqual(["address"]);
  });
});

describe("الانتقالات", () => {
  async function shipOrderAtPrep() {
    const customer = await newCustomer(t);
    const address = await addAddress(t, customer, "jazan");
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "headlamp" }], fulfillment: "ship", city_id: "jazan", address_id: address, vin: VIN });
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
    return { customer, req };
  }

  it("«شُحن» لطلب غير مدفوع أو بلا مطابقة يُرفض من دالة القاعدة ولو نودي مباشرة", async () => {
    const { req } = await shipOrderAtPrep();
    // نضعه في التجهيز بلا دفع (كأنه نودي بخلل) ثم نحاول الشحن
    await t.query("update public.requests set stage = 'prep' where id = $1", [req.id]);
    const unpaid = await errorOf(t.run(team.supervisor.actor, "select public.transition_request($1, 'prep', 'shipped')", [req.id]));
    expect(unpaid.message).toBe("condition_failed");
    expect(unpaid.detail).toBe("paid");

    await t.query("update public.requests set payment_status = 'paid' where id = $1", [req.id]);
    const unmatched = await errorOf(t.run(team.supervisor.actor, "select public.transition_request($1, 'prep', 'shipped')", [req.id]));
    expect(unmatched.detail).toBe("matched");

    // المطابقة بالتعديل المباشر المسموح للمشرف: رقم القطعة يسجّل من طابق ومتى
    await t.run(team.supervisor.actor, "update public.request_items set part_number = '81110-60K60' where request_id = $1", [req.id]);
    const matched = await t.query<{ matched_by: string; matched_at: string }>("select matched_by, matched_at from public.request_items where request_id = $1", [req.id]);
    expect(matched[0].matched_by).toBe(team.supervisor.id);
    const noShipment = await errorOf(t.run(team.supervisor.actor, "select public.transition_request($1, 'prep', 'shipped')", [req.id]));
    expect(noShipment.detail).toBe("shipment");
  });

  it("المرحلة المتوقعة الخاطئة والانتقال بلا قاعدة يُرفضان", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const stale = await errorOf(t.run(team.supervisor.actor, "select public.transition_request($1, 'confirmed', 'prep')", [req.id]));
    expect(stale.message).toBe("stage_mismatch");
    const noRule = await errorOf(t.run(team.supervisor.actor, "select public.transition_request($1, 'requested', 'delivered')", [req.id]));
    expect(noRule.message).toBe("no_rule");
    const dedicated = await errorOf(t.run(team.supervisor.actor, "select public.transition_request($1, 'requested', 'confirmed')", [req.id]));
    expect(dedicated.message).toBe("use_dedicated_function");
  });

  it("العميل يلغي قبل الدفع بنفسه، وبعد الدفع لا", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const cancelled = await t.run<{ stage: string }>(customer.actor, "select * from public.customer_cancel($1, 'غيرت رأيي')", [req.id]);
    expect(cancelled[0].stage).toBe("cancelled");

    const paidReq = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [paidReq.id]);
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 45000, $2)", [paidReq.id, `ref-${paidReq.id}`]);
    const err = await errorOf(t.run(customer.actor, "select public.customer_cancel($1)", [paidReq.id]));
    expect(err.message).toBe("forbidden");
  });

  it("المرحلة النهائية لا تتغير إلا يدوياً للقائد بسبب، ويُسجَّل في النشاط", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(customer.actor, "select public.customer_cancel($1)", [req.id]);
    const finalStage = await errorOf(t.run(team.supervisor.actor, "select public.transition_request($1, 'cancelled', 'requested')", [req.id]));
    expect(finalStage.message).toBe("final");
    const sup = await errorOf(t.run(team.supervisor.actor, "select public.force_request_stage($1, 'cancelled', 'requested', 'خطأ')", [req.id]));
    expect(sup.message).toBe("forbidden");
    const reopened = await t.run<{ stage: string; cancelled_at: string | null }>(
      team.leader.actor,
      "select stage, cancelled_at from public.force_request_stage($1, 'cancelled', 'requested', 'ألغاه العميل بالخطأ')",
      [req.id],
    );
    expect(reopened[0]).toEqual({ stage: "requested", cancelled_at: null });
    const log = await t.query<{ action: string }>("select action from public.activity_log where entity_id = $1 and action = 'request.force_stage'", [req.id]);
    expect(log).toHaveLength(1);
  });

  it("المشرف بلا صلاحية الاسترداد يُرفض نداؤه المباشر", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 45000, $2)", [req.id, `ref-${req.id}`]);
    const denied = await errorOf(t.run(team.supervisor.actor, "select public.refund_payment($1, 1000, 'خطأ منا')", [req.id]));
    expect(denied.message).toBe("forbidden");
    const ok = await t.run<{ payment_status: string }>(team.leader.actor, "select * from public.refund_payment($1, 1000, 'خطأ منا')", [req.id]);
    expect(ok[0].payment_status).toBe("partially_refunded");
  });

  it("رقم العملية للرابط اليدوي فريد", async () => {
    const customer = await newCustomer(t);
    const a = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const b = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    for (const r of [a, b]) await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'riyadh')", [r.id]);
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 45000, 'MOY-1')", [a.id]);
    const dup = await errorOf(t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 45000, 'MOY-1')", [b.id]));
    expect(dup.message).toBe("duplicate_reference");
  });
});

describe("واتساب", () => {
  it("فتح رسالة الاعتماد لا يبدأ مهلة الدفع، و«أرسلتها» يبدؤها", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
    const opened = await t.run<{ id: string; opened_by: string }>(
      team.supervisor.actor,
      "select * from public.mark_message_opened($1, 'approved_online', 'هلا، اعتمدنا طلبك')",
      [req.id],
    );
    expect(opened[0].opened_by).toBe(team.supervisor.id);
    expect((await requestRow(req.id)).payment_link_sent_at).toBeNull();
    await t.run(team.supervisor.actor, "select public.mark_payment_link_sent($1, $2)", [req.id, opened[0].id]);
    expect((await requestRow(req.id)).payment_link_sent_at).not.toBeNull();
  });
});

describe("العميل يرى طلباته فقط", () => {
  it("لا يقرأ طلب غيره ولا بنوده ولا يكتب في الطلبات مباشرة", async () => {
    const owner = await newCustomer(t);
    const other = await newCustomer(t);
    const req = await submitPartOrder(t, owner, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const mine = await t.run(owner.actor, "select id from public.requests");
    expect(mine.map((r) => r.id)).toEqual([req.id]);
    expect(await t.run(other.actor, "select id from public.requests where id = $1", [req.id])).toHaveLength(0);
    expect(await t.run(other.actor, "select id from public.request_items where request_id = $1", [req.id])).toHaveLength(0);
    const cancel = await errorOf(t.run(other.actor, "select public.customer_cancel($1)", [req.id]));
    expect(cancel.message).toBe("not_found");
    const write = await errorOf(t.run(owner.actor, "update public.requests set total = 1 where id = $1", [req.id]));
    expect(write.message).toMatch(/permission denied/);
    const insert = await errorOf(
      t.run(owner.actor, "insert into public.request_items (request_id, item_type, label, quantity) values ($1, 'part', 'x', 1)", [req.id]),
    );
    expect(insert.message).toMatch(/permission denied/);
  });
});

describe("التسلسل", () => {
  it("1000 طلب تجريبي بلا رمز مكرر", async () => {
    // 50 عميلاً × 20 طلباً (حد الإرسال 20 في 10 دقائق لكل عميل)
    const customers = [];
    for (let i = 0; i < 50; i++) customers.push(await newCustomer(t));
    await t.exec("set statement_timeout = 0");
    const payloads = customers.flatMap((c) =>
      Array.from({ length: 20 }, () => ({
        sub: (c.actor as { sub: string }).sub,
        phone: (c.actor as { phone: string }).phone,
        payload: {
          idempotency_key: idempotencyKey(),
          kind: "part",
          items: [{ item_type: "part", item_ref: "starter", grade: "agency", quantity: 1 }],
          fulfillment: "pickup",
          consent: CONSENT,
        },
      })),
    );
    await t.query(
      `do $$
       declare x jsonb;
       begin
         for x in select value from jsonb_array_elements($json$${JSON.stringify(payloads)}$json$::jsonb) loop
           perform set_config('request.jwt.claims', jsonb_build_object('sub', x ->> 'sub', 'role', 'authenticated', 'phone', x ->> 'phone')::text, true);
           perform public.submit_order(x -> 'payload');
         end loop;
       end $$`,
    );
    const stats = await t.query<{ n: number; distinct_codes: number }>(
      "select count(*)::int as n, count(distinct code)::int as distinct_codes from public.requests",
    );
    expect(stats[0].n).toBeGreaterThanOrEqual(1000);
    expect(stats[0].distinct_codes).toBe(stats[0].n);
  }, 120_000);
});
