/**
 * مسارات اللوحة والموقع الباقية: بنود الإصلاح بعد الفحص، وطلب الخصم وقرار القائد، والحظر، والطلب
 * المفقود، و«صحّح العنوان»، وانتهاء مهلة الدفع، وحد المحاولات، وحجز مخزون حائل وتثبيته، و«لم تتوفر».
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

const VIN = "JTMHV05J604123456";

let t: TestDb;
let team: Team;

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
  await setupJazan(t);
  await setBox(t, "headlamp", { l: 70, w: 40, h: 35, weight_kg: 3 });
  await setGeneralPrice(t, team.leader.actor, "part", "headlamp", "agency", 80000);
  await setGeneralPrice(t, team.leader.actor, "part", "starter", "agency", 45000);
  await setGeneralPrice(t, team.leader.actor, "labor", "electrical-check", null, 15000);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

async function requestRow(id: string) {
  return (await t.query<Record<string, unknown>>("select * from public.requests where id = $1", [id]))[0];
}

describe("بنود الإصلاح بعد الفحص", () => {
  it("تُضاف من قائمة الأسعار، وما لا سعر له طلب تسعير", async () => {
    const customer = await newCustomer(t);
    const date = await t.query<{ d: string }>(
      `select to_char(d, 'YYYY-MM-DD') as d from generate_series(public.riyadh_date() + 2, public.riyadh_date() + 9, interval '1 day') as d
       where extract(dow from d) <> 5 limit 1`,
    );
    const rows = await t.run<{ id: string }>(customer.actor, "select id from public.submit_order($1::jsonb)", [
      JSON.stringify({
        idempotency_key: idempotencyKey(),
        kind: "booking",
        vehicle: { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "كامري 2020" },
        service_key: "electrical-check",
        service_label: "فحص كهرباء وكمبيوتر",
        services: [{ service_slug: "electrical-check", label: "فحص كهرباء وكمبيوتر" }],
        slot_date: date[0].d,
        slot_time: "17:00",
        consent: CONSENT,
      }),
    ]);
    const id = rows[0].id;
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'cash')", [id]);
    const added = await t.run<{ item_type: string; unit_price: number | null; price_locked_at: string | null }>(
      team.supervisor.actor,
      "select item_type, unit_price, price_locked_at from public.add_request_items($1, $2::jsonb)",
      [id, JSON.stringify([{ item_type: "part", item_ref: "starter", grade: "agency" }, { item_type: "labor", item_ref: "alternator-starter" }])],
    );
    expect(added[0]).toMatchObject({ item_type: "part", unit_price: 45000 });
    expect(added[0].price_locked_at).not.toBeNull();
    expect(added[1]).toMatchObject({ item_type: "labor", unit_price: null });
    const open = await t.query("select id from public.price_requests where request_id = $1 and status = 'open'", [id]);
    expect(open).toHaveLength(1);
    expect((await requestRow(id)).total).toBeNull();
  });
});

describe("الخصم", () => {
  it("المشرف يطلب والقائد يقبل، فيتبع المبلغ المطلوب الإجمالي الجديد", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
    const d = await t.run<{ id: string; status: string }>(team.supervisor.actor, "select id, status from public.request_discount($1, 5000, null, 'عميل دائم')", [req.id]);
    expect(d[0].status).toBe("open");
    const denied = await errorOf(t.run(team.supervisor.actor, "select public.decide_discount($1, true)", [d[0].id]));
    expect(denied.message).toBe("forbidden");
    await t.run(team.leader.actor, "select public.decide_discount($1, true, 'موافق')", [d[0].id]);
    const row = await requestRow(req.id);
    expect(row).toMatchObject({ discount_amount: 5000, total: 40000, amount: 40000 });
  });
});

describe("الحظر والطلب المفقود وحد المحاولات", () => {
  it("العميل المحظور لا يرسل طلباً", async () => {
    const customer = await newCustomer(t);
    await t.run(team.supervisor.actor, "select public.set_customer_blocked($1, true, 'إساءة')", [customer.id]);
    const err = await errorOf(submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" }));
    expect(err.message).toBe("customer_blocked");
    const viewer = await errorOf(t.run(team.viewer.actor, "select public.set_customer_blocked($1, false)", [customer.id]));
    expect(viewer.message).toBe("forbidden");
  });

  it("الطلب المفقود يُكتب في القاعدة من الزائر عبر الخادم، ويقرؤه من له صلاحية التقارير", async () => {
    const entry = JSON.stringify({ reason: "no_result", part_name: "قطعة نادرة", make: "تويوتا", model: "كامري", year: 2020, query: "قطعة نادرة" });
    // الزائر لا ينفّذ الدالة مباشرة (كان عدّاد الزوار واحداً يملؤه أي زائر): الخادم يحدّه بعنوانه ثم يكتب
    expect((await errorOf(t.run({ role: "anon" }, "select public.log_demand_gap($1::jsonb)", [entry]))).message).toMatch(/permission denied/);
    await t.run({ role: "service_role" }, "select public.log_demand_gap($1::jsonb)", [entry]);
    const rows = await t.run<{ part_name: string }>(team.supervisor.actor, "select part_name from public.demand_gap where query = 'قطعة نادرة'");
    expect(rows).toHaveLength(1);
    expect(await t.run(team.viewer.actor, "select * from public.demand_gap")).toHaveLength(0);
  });

  it("طلب كود الدخول بحد 5 في الساعة لكل جوال، والعدّاد للخادم وحده", async () => {
    const service = { role: "service_role" } as const;
    const results: boolean[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await t.run<{ ok: boolean }>(service, "select public.check_rate_limit('otp_phone', '0551234567') as ok");
      results.push(r[0].ok);
    }
    expect(results).toEqual([true, true, true, true, true, false]);
    const bad = await errorOf(t.run(service, "select public.check_rate_limit('anything', 'x')"));
    expect(bad.message).toBe("unknown_rate_scope");
    // من ينادي العدّاد مباشرة يستنزف حد جوال غيره: لا الزائر ولا العميل ولا الموظف ينفّذه
    const customer = await newCustomer(t);
    for (const actor of [{ role: "anon" } as const, customer.actor, team.supervisor.actor]) {
      const denied = await errorOf(t.run(actor, "select public.check_rate_limit('otp_phone', '0559999999')"));
      expect(denied.message).toMatch(/permission denied/);
    }
    const first = await t.run<{ ok: boolean }>(service, "select public.check_rate_limit('otp_phone', '0559999999') as ok");
    expect(first[0].ok).toBe(true);
  });
});

describe("التوصيل بعد الإرسال", () => {
  it("«صحّح العنوان»: مباشر داخل المدينة قبل البوليصة، وغيره طلب للمشرف", async () => {
    const customer = await newCustomer(t);
    const a1 = await addAddress(t, customer, "jazan");
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "headlamp" }], fulfillment: "ship", city_id: "jazan", address_id: a1, vin: VIN });
    const a2 = await addAddress(t, customer, "jazan", { district: "حي آخر", short_address: "WXYZ9876" });
    const same = await t.run<{ r: { status: string } }>(customer.actor, "select public.customer_update_address($1, $2) as r", [req.id, a2]);
    expect(same[0].r.status).toBe("updated");
    expect((await requestRow(req.id)).address_id).toBe(a2);
    const a3 = await addAddress(t, customer, "riyadh");
    const other = await t.run<{ r: { status: string } }>(customer.actor, "select public.customer_update_address($1, $2) as r", [req.id, a3]);
    expect(other[0].r.status).toBe("requested");
    expect((await requestRow(req.id)).needs_attention).toBe("address_change");
  });

  it("انتهاء مهلة الدفع حالة دفع لا مرحلة، ورابط جديد يعيدها «غير مدفوع»", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
    const early = await errorOf(t.run(team.supervisor.actor, "select public.expire_payment($1)", [req.id]));
    expect(early.message).toBe("not_awaiting_payment");
    await t.run(team.supervisor.actor, "select public.mark_payment_link_sent($1)", [req.id]);
    const expired = await t.run<{ stage: string; payment_status: string }>(team.supervisor.actor, "select stage, payment_status from public.expire_payment($1)", [req.id]);
    expect(expired[0]).toEqual({ stage: "confirmed", payment_status: "expired" });
    const relinked = await t.run<{ payment_status: string }>(team.supervisor.actor, "select payment_status from public.mark_payment_link_sent($1)", [req.id]);
    expect(relinked[0].payment_status).toBe("unpaid");
  });
});

describe("مخزون حائل و«لم تتوفر»", () => {
  it("الاعتماد يحجز كمية حائل ويرفض ما يتجاوز المتاح، والدفع يثبتها", async () => {
    const inv = await t.run<{ id: string }>(
      team.leader.actor,
      "insert into public.inventory (sku, part_key, grade, name, qty_hail) values ('ST-1', 'starter', 'agency', 'سلف تجربة', 2) returning id",
    );
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const item = await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [req.id]);
    const notHail = await errorOf(
      t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'riyadh', null, null, $2::jsonb)", [
        req.id,
        JSON.stringify([{ request_item_id: item[0].id, inventory_id: inv[0].id, quantity: 1 }]),
      ]),
    );
    expect(notHail.message).toBe("reservations_need_hail");
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail', null, null, $2::jsonb)", [
      req.id,
      JSON.stringify([{ request_item_id: item[0].id, inventory_id: inv[0].id, quantity: 1 }]),
    ]);
    expect((await t.query<{ qty_reserved: number }>("select qty_reserved from public.inventory where id = $1", [inv[0].id]))[0].qty_reserved).toBe(1);
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'cash', 45000)", [req.id]);
    const after = await t.query<{ qty_hail: number; qty_reserved: number }>("select qty_hail, qty_reserved from public.inventory where id = $1", [inv[0].id]);
    expect(after[0]).toEqual({ qty_hail: 1, qty_reserved: 0 });

    const second = await submitPartOrder(t, customer, { items: [{ item_ref: "starter", quantity: 2 }], fulfillment: "pickup" });
    const item2 = await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [second.id]);
    const over = await errorOf(
      t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail', null, null, $2::jsonb)", [
        second.id,
        JSON.stringify([{ request_item_id: item2[0].id, inventory_id: inv[0].id, quantity: 2 }]),
      ]),
    );
    expect(over.message).toBe("insufficient_stock");
  });

  it("«لم تتوفر» قبل الاعتماد: البند يخرج من المجموع ويُسجَّل في الطلب المفقود", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }, { item_ref: "headlamp" }], fulfillment: "pickup" });
    expect(req.items_subtotal).toBe(125000);
    // حالة البند لا تُكتب مباشرة (كانت تُكتب في أي مرحلة فيتغير مجموع طلب مدفوع): بالدالة فقط
    const direct = await errorOf(
      t.run(team.supervisor.actor, "update public.request_items set status = 'unavailable' where request_id = $1 and item_ref = 'headlamp'", [req.id]),
    );
    expect(direct.message).toMatch(/permission denied/);
    expect((await requestRow(req.id)).items_subtotal).toBe(125000);
    const item = await t.query<{ id: string }>("select id from public.request_items where request_id = $1 and item_ref = 'headlamp'", [req.id]);
    await t.run(team.supervisor.actor, "select public.order_item_unavailable($1)", [item[0].id]);
    expect((await requestRow(req.id)).items_subtotal).toBe(45000);
    const gap = await t.query<{ reason: string }>("select reason from public.demand_gap where request_id = $1", [req.id]);
    expect(gap[0].reason).toBe("unavailable");
    const events = await t.query<{ type: string }>("select type from public.request_events where request_id = $1 and type = 'edit'", [req.id]);
    expect(events.length).toBeGreaterThan(0);
    // المشرف بلا صلاحية الاعتماد لا يعدّل البنود
    const none = await t.run(team.viewer.actor, "update public.request_items set brand = 'x' where request_id = $1 returning id", [req.id]);
    expect(none).toHaveLength(0);
    const denied = await errorOf(t.run(team.viewer.actor, "select public.order_item_unavailable($1)", [item[0].id]));
    expect(denied.message).toBe("forbidden");
  });
});
