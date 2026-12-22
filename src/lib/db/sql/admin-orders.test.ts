/**
 * معالجة الطلبات في لوحة التحكم (برومت v3.0 §5.3، والملحق ب 7.1 و9.3 و10.3 و11): دوال
 * 20261216120100_admin_orders.sql، وما تعتمد عليه صفحة الطلب من RLS والمحفّزات: المطابقة والكشفية
 * والملاحظات بتحديث مباشر، وفتح الرسالة لا يبدأ مهلة الدفع، والاسترداد بصلاحيته، ووثيقة الصيانة عند التسليم.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ORDER_TEMPLATE_ROWS } from "@/lib/admin/orders/templates";
import { createStaff, createTestDb, type Actor, type TestDb } from "./harness";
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
let refunder: { id: string; actor: Actor };

interface RequestRow {
  id: string;
  code: string;
  stage: string;
  payment_status: string;
  payment_type: string | null;
  amount: number | null;
  items_subtotal: number | null;
  shipping_fee: number | null;
  total: number | null;
  origin_id: string | null;
  approved_date: string | null;
  approved_time: string | null;
  awaiting_fields: string[] | null;
  awaiting_since: string | null;
  payment_link_sent_at: string | null;
  details: { label: string; value: string }[];
  kashfiya: Record<string, unknown> | null;
}

async function requestRow(id: string): Promise<RequestRow> {
  const rows = await t.query<RequestRow>(
    `select id, code, stage, payment_status, payment_type, amount, items_subtotal, shipping_fee, total, origin_id,
       to_char(approved_date, 'YYYY-MM-DD') as approved_date, approved_time, awaiting_fields, awaiting_since,
       payment_link_sent_at, details, kashfiya
     from public.requests where id = $1`,
    [id],
  );
  return rows[0];
}

/** أيام عمل قادمة (ليست جمعة) «YYYY-MM-DD» */
async function workDays(count: number, from = 2): Promise<string[]> {
  const rows = await t.query<{ d: string }>(
    `select to_char(d, 'YYYY-MM-DD') as d
     from generate_series(public.riyadh_date() + $1::int, public.riyadh_date() + $1::int + 20, interval '1 day') as d
     where extract(dow from d) <> 5 limit $2`,
    [from, count],
  );
  return rows.map((r) => r.d);
}

async function nextFriday(): Promise<string> {
  const rows = await t.query<{ d: string }>(
    `select to_char(d, 'YYYY-MM-DD') as d
     from generate_series(public.riyadh_date() + 1, public.riyadh_date() + 8, interval '1 day') as d
     where extract(dow from d) = 5 limit 1`,
  );
  return rows[0].d;
}

async function submitBooking(customer: { actor: Actor }, date: string, time: string, services: string[] = ["electrical-check"]): Promise<string> {
  const names = await t.query<{ slug: string; name: string }>("select slug, name from public.services where slug = any($1)", [services]);
  const rows = await t.run<{ id: string }>(customer.actor, "select id from public.submit_order($1::jsonb)", [
    JSON.stringify({
      idempotency_key: idempotencyKey(),
      kind: "booking",
      vehicle: { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "تويوتا كامري 2020" },
      service_key: services[0],
      service_label: names.find((n) => n.slug === services[0])?.name ?? services[0],
      services: services.map((slug) => ({ service_slug: slug, label: names.find((n) => n.slug === slug)?.name ?? slug })),
      slot_date: date,
      slot_time: time,
      consent: CONSENT,
    }),
  ]);
  return rows[0].id;
}

async function submitTow(customer: { actor: Actor }, band: string | null): Promise<string> {
  const rows = await t.run<{ id: string }>(customer.actor, "select id from public.submit_order($1::jsonb)", [
    JSON.stringify({
      idempotency_key: idempotencyKey(),
      kind: "tow",
      vehicle: { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "تويوتا كامري 2020" },
      service_key: "tow",
      service_label: "سطحة",
      items: [{ item_type: "tow", item_ref: band, quantity: 1, label: "سطحة" }],
      details: [{ label: "المشكلة", value: "ما تشتغل" }],
      consent: CONSENT,
    }),
  ]);
  return rows[0].id;
}

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
  refunder = await createStaff(t, `refund${Date.now()}`, "supervisor", ["approve", "confirm_payment", "cancel", "refund", "ship"]);
  await setupJazan(t);
  await setBox(t, "headlamp", { l: 70, w: 40, h: 35, weight_kg: 3 });
  await setBox(t, "alternator", { l: 30, w: 25, h: 25, weight_kg: 7 });
  await setGeneralPrice(t, team.leader.actor, "part", "headlamp", "agency", 80000);
  await setGeneralPrice(t, team.leader.actor, "part", "alternator", "agency", 85000);
  await setGeneralPrice(t, team.leader.actor, "part", "starter", "agency", 45000);
  await setGeneralPrice(t, team.leader.actor, "labor", "electrical-check", null, 15000);
  await setGeneralPrice(t, team.leader.actor, "labor", "alignment", null, 12000);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

describe("order_approve: «اعتمد» بمبلغ محسوب وموعد ومصدر واحد", () => {
  it("سلة لجازان: المبلغ من البنود والرسوم بلا أي مبلغ من المشرف، والمصدر واحد، وطلب التوصيل كاملاً فقط", async () => {
    const customer = await newCustomer(t);
    const address = await addAddress(t, customer, "jazan");
    const req = await submitPartOrder(t, customer, {
      items: [{ item_ref: "headlamp" }, { item_ref: "alternator" }],
      fulfillment: "ship",
      city_id: "jazan",
      address_id: address,
      vin: VIN,
    });
    expect(req.stage).toBe("requested");
    expect(req.shipping_fee).not.toBeNull();
    expect(req.total).toBe(165000 + (req.shipping_fee ?? 0));

    const noOrigin = await errorOf(t.run(team.supervisor.actor, "select public.order_approve($1, 'full')", [req.id]));
    expect(noOrigin.message).toBe("origin_required");
    const deposit = await errorOf(t.run(team.supervisor.actor, "select public.order_approve($1, 'cash', 'riyadh')", [req.id]));
    expect(deposit.message).toBe("delivery_requires_full");

    await t.run(team.supervisor.actor, "select public.order_approve($1, 'full', 'riyadh')", [req.id]);
    const row = await requestRow(req.id);
    expect(row).toMatchObject({ stage: "confirmed", payment_type: "full", origin_id: "riyadh", amount: req.total, approved_date: null, approved_time: null });
    const snapshot = await t.query<{ s: { items: unknown[]; shipping_fee: number; total: number; origin_id: string } }>(
      "select approval_snapshot as s from public.requests where id = $1",
      [req.id],
    );
    expect(snapshot[0].s.items).toHaveLength(2);
    expect(snapshot[0].s).toMatchObject({ shipping_fee: req.shipping_fee, total: req.total, origin_id: "riyadh" });
  });

  it("الحجز من مخزون حائل يرفض ما يتجاوز المتاح", async () => {
    await t.query("insert into public.inventory (sku, part_key, grade, name, qty_hail) values ('ORD-ALT', 'alternator', 'agency', 'دينمو وكالة', 1) on conflict do nothing");
    const inv = (await t.query<{ id: string }>("select id from public.inventory where sku = 'ORD-ALT'"))[0].id;
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "alternator", quantity: 2 }], fulfillment: "pickup" });
    const item = (await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [req.id]))[0].id;
    const over = await errorOf(
      t.run(team.supervisor.actor, "select public.order_approve($1, 'full', 'hail', null, null, $2::jsonb)", [
        req.id,
        JSON.stringify([{ request_item_id: item, inventory_id: inv, quantity: 2 }]),
      ]),
    );
    expect(over.message).toBe("insufficient_stock");
    await t.run(team.supervisor.actor, "select public.order_approve($1, 'full', 'hail', null, null, $2::jsonb)", [
      req.id,
      JSON.stringify([{ request_item_id: item, inventory_id: inv, quantity: 1 }]),
    ]);
    const stock = await t.query<{ qty_reserved: number }>("select qty_reserved from public.inventory where id = $1", [inv]);
    expect(stock[0].qty_reserved).toBe(1);
  });

  it("الحجز يُعتمد بموعده، والموعد الجديد يُفحص: الجمعة مرفوضة، والسعة تمنع الموعد الممتلئ", async () => {
    const [day, other] = await workDays(2);
    const one = await newCustomer(t);
    const two = await newCustomer(t);
    const first = await submitBooking(one, day, "17:00");
    const second = await submitBooking(two, other, "17:00");

    await t.run(team.supervisor.actor, "select public.order_approve($1, 'cash')", [first]);
    expect(await requestRow(first)).toMatchObject({ stage: "confirmed", approved_date: day, approved_time: "17:00", amount: 15000 });

    const friday = await errorOf(t.run(team.supervisor.actor, "select public.order_approve($1, 'cash', null, $2::date, '17:00')", [second, await nextFriday()]));
    expect(friday.message).toBe("invalid_slot");
    const badTime = await errorOf(t.run(team.supervisor.actor, "select public.order_approve($1, 'cash', null, $2::date, '13:10')", [second, day]));
    expect(badTime.message).toBe("invalid_slot");

    await t.query("insert into public.settings (key, value, is_public) values ('slot_capacity', '{\"electrical\": 1}', true) on conflict (key) do update set value = excluded.value");
    try {
      const full = await errorOf(t.run(team.supervisor.actor, "select public.order_approve($1, 'cash', null, $2::date, '17:00')", [second, day]));
      expect(full.message).toBe("slot_full");
      await t.run(team.supervisor.actor, "select public.order_approve($1, 'cash', null, $2::date, '17:30')", [second, day]);
      expect(await requestRow(second)).toMatchObject({ stage: "confirmed", approved_date: day, approved_time: "17:30" });
    } finally {
      await t.query("update public.settings set value = '{}' where key = 'slot_capacity'");
    }
  });

  it("طلب بلا بند نشط لا يُعتمد، ومن لا يملك الاعتماد يُرفض", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const forbidden = await errorOf(t.run(team.viewer.actor, "select public.order_approve($1, 'full', 'hail')", [req.id]));
    expect(forbidden).toMatchObject({ message: "forbidden", code: "42501" });
    const item = (await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [req.id]))[0].id;
    await t.run(team.supervisor.actor, "select public.order_item_unavailable($1)", [item]);
    const empty = await errorOf(t.run(team.supervisor.actor, "select public.order_approve($1, 'full', 'hail')", [req.id]));
    expect(empty.message).toBe("items_required");
    const anon = await errorOf(t.run({ role: "anon" }, "select public.order_approve($1, 'full', 'hail')", [req.id]));
    expect(anon.message).toMatch(/permission denied/);
  });
});

describe("«لم تتوفر» لكل بند قبل الاعتماد (الملحق ب 7.1)", () => {
  it("البند يخرج من المجموع، والرسوم تُعاد للباقي، ويُسجَّل في الطلب المفقود، والتراجع يعيده", async () => {
    const customer = await newCustomer(t);
    const address = await addAddress(t, customer, "jazan");
    const req = await submitPartOrder(t, customer, {
      items: [{ item_ref: "headlamp" }, { item_ref: "alternator" }],
      fulfillment: "ship",
      city_id: "jazan",
      address_id: address,
      vin: VIN,
    });
    const items = await t.query<{ id: string; item_ref: string }>("select id, item_ref from public.request_items where request_id = $1 order by sort", [req.id]);
    const headlamp = items.find((i) => i.item_ref === "headlamp")!.id;

    await t.run(team.supervisor.actor, "select public.order_item_unavailable($1)", [headlamp]);
    const after = await requestRow(req.id);
    expect(after.items_subtotal).toBe(85000);
    // الدينمو وحده 7 كجم: شريحة 10 كجم (3500) بدل شريحة الشمعة الحجمية
    expect(after.shipping_fee).toBe(3500);
    expect(after.total).toBe(88500);
    expect(after.shipping_fee).not.toBe(req.shipping_fee);
    const gap = await t.query<{ part_name: string; reason: string }>("select part_name, reason from public.demand_gap where request_id = $1", [req.id]);
    expect(gap).toHaveLength(1);
    expect(gap[0].reason).toBe("unavailable");

    const twice = await errorOf(t.run(team.supervisor.actor, "select public.order_item_unavailable($1)", [headlamp]));
    expect(twice.message).toBe("item_not_active");

    await t.run(team.supervisor.actor, "select public.order_item_restore($1)", [headlamp]);
    const restored = await requestRow(req.id);
    expect(restored).toMatchObject({ items_subtotal: 165000, shipping_fee: req.shipping_fee, total: req.total });
    expect(await t.query("select 1 from public.demand_gap where request_id = $1", [req.id])).toHaveLength(0);

    // رسالة الاعتماد تعرضه محذوفاً: نسخة الاعتماد تحفظ المحذوف والمجموع الجديد
    await t.run(team.supervisor.actor, "select public.order_item_unavailable($1)", [headlamp]);
    await t.run(team.supervisor.actor, "select public.order_approve($1, 'full', 'riyadh')", [req.id]);
    const snapshot = await t.query<{ s: { items: unknown[]; removed_items: { status: string }[]; total: number } }>(
      "select approval_snapshot as s from public.requests where id = $1",
      [req.id],
    );
    expect(snapshot[0].s.items).toHaveLength(1);
    expect(snapshot[0].s.removed_items).toEqual([expect.objectContaining({ status: "unavailable" })]);
    expect(snapshot[0].s.total).toBe(88500);

    // بعد الاعتماد لا «لم تتوفر» ولا تراجع
    const late = await errorOf(t.run(team.supervisor.actor, "select public.order_item_restore($1, 'confirmed')", [headlamp]));
    expect(late.message).toBe("stage_mismatch");
  });

  it("بند بلا سعر: «لم تتوفر» تلغي طلب تسعيره، والتراجع يعيده", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "coil" }, { item_ref: "starter" }], fulfillment: "pickup" });
    expect(req.total).toBeNull();
    const coil = (await t.query<{ id: string }>("select id from public.request_items where request_id = $1 and item_ref = 'coil'", [req.id]))[0].id;
    await t.run(team.supervisor.actor, "select public.order_item_unavailable($1)", [coil]);
    expect((await requestRow(req.id)).total).toBe(45000);
    expect(await t.query("select 1 from public.price_requests where request_id = $1 and status = 'open'", [req.id])).toHaveLength(0);
    await t.run(team.supervisor.actor, "select public.order_item_restore($1)", [coil]);
    expect((await requestRow(req.id)).total).toBeNull();
    expect(await t.query("select 1 from public.price_requests where request_id = $1 and status = 'open'", [req.id])).toHaveLength(1);
  });
});

describe("«بانتظار بيانات منك» من اللوحة", () => {
  it("المشرف يطلب رقم الهيكل: يتوقف العدّاد بحقوله، ثم يستأنف العميل", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const bad = await errorOf(t.run(team.supervisor.actor, "select public.order_request_data($1, array['phone'])", [req.id]));
    expect(bad.message).toBe("invalid_entry");
    const none = await errorOf(t.run(team.supervisor.actor, "select public.order_request_data($1, array[]::text[])", [req.id]));
    expect(none.message).toBe("invalid_entry");

    await t.run(team.supervisor.actor, "select public.order_request_data($1, array['vin'])", [req.id]);
    const waiting = await requestRow(req.id);
    expect(waiting).toMatchObject({ stage: "awaiting_data", awaiting_fields: ["vin"] });
    expect(waiting.awaiting_since).not.toBeNull();

    await t.run(customer.actor, "select public.customer_resume($1, $2::jsonb)", [req.id, JSON.stringify({ vin: VIN })]);
    expect(await requestRow(req.id)).toMatchObject({ stage: "requested", awaiting_fields: null, awaiting_since: null });
  });

  it("للحجز لا قاعدة انتقال، ومن لا يملك الاعتماد يُرفض", async () => {
    const [day] = await workDays(1, 4);
    const customer = await newCustomer(t);
    const booking = await submitBooking(customer, day, "09:30");
    const noRule = await errorOf(t.run(team.supervisor.actor, "select public.order_request_data($1, array['vin'])", [booking]));
    expect(noRule.message).toBe("no_rule");
    const forbidden = await errorOf(t.run(team.viewer.actor, "select public.order_request_data($1, array['vin'])", [booking]));
    expect(forbidden.message).toBe("forbidden");
  });
});

describe("الموعد: الحِمل والتأجيل", () => {
  it("order_slot_load يعدّ طلبات كل موعد لكل مجموعة، وorder_reschedule يسجّل القديم والجديد", async () => {
    const [day, later] = await workDays(2, 6);
    const one = await newCustomer(t);
    const two = await newCustomer(t);
    const a = await submitBooking(one, day, "10:00", ["electrical-check", "alignment"]);
    const b = await submitBooking(two, day, "10:00", ["alignment"]);

    const load = await t.run<{ load: { time: string; total: number; alignment: number; electrical: number }[] }>(
      team.supervisor.actor,
      "select public.order_slot_load($1::date) as load",
      [day],
    );
    expect(load[0].load).toEqual([{ time: "10:00", total: 2, alignment: 2, electrical: 1 }]);
    const customerCall = await errorOf(t.run(one.actor, "select public.order_slot_load($1::date)", [day]));
    expect(customerCall.message).toBe("forbidden");

    const early = await errorOf(t.run(team.supervisor.actor, "select public.order_reschedule($1, $2::date, '11:00')", [a, later]));
    expect(early.message).toBe("stage_mismatch");
    await t.run(team.supervisor.actor, "select public.order_approve($1, 'cash')", [a]);
    await t.run(team.supervisor.actor, "select public.order_reschedule($1, $2::date, '11:00', 'طلب العميل')", [a, later]);
    expect(await requestRow(a)).toMatchObject({ approved_date: later, approved_time: "11:00" });
    const events = await t.query<{ data: { rescheduled: { to_time: string }; reason: string } }>(
      "select data from public.request_events where request_id = $1 and type = 'edit' and data ? 'rescheduled'",
      [a],
    );
    expect(events).toHaveLength(1);
    expect(events[0].data).toMatchObject({ rescheduled: { to_time: "11:00" }, reason: "طلب العميل" });

    const past = await errorOf(t.run(team.supervisor.actor, "select public.order_reschedule($1, public.riyadh_date() - 1, '11:00')", [a]));
    expect(past.message).toBe("invalid_slot");
    expect(b).toBeTruthy();
  });

  it("التأجيل لما يُعمل في المركز فقط", async () => {
    const customer = await newCustomer(t);
    const [day] = await workDays(1, 3);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.order_approve($1, 'cash', 'hail')", [req.id]);
    const err = await errorOf(t.run(team.supervisor.actor, "select public.order_reschedule($1, $2::date, '11:00')", [req.id, day]));
    expect(err).toMatchObject({ message: "condition_failed", detail: "onsite" });
  });
});

describe("السطحة: الشريحة من جدول القائد، وبيانات السائق", () => {
  beforeAll(async () => {
    await t.query(
      `insert into public.settings (key, value, is_public) values ('tow_bands', $1::jsonb, true)
       on conflict (key) do update set value = excluded.value`,
      [
        JSON.stringify([
          { key: "in_hail:0-10", label: "داخل حائل حتى 10 كم", scope: "inside", km_from: 0, km_to: 10 },
          { key: "in_hail:10-30", label: "داخل حائل 10 إلى 30 كم", scope: "inside", km_from: 10, km_to: 30 },
        ]),
      ],
    );
    await setGeneralPrice(t, team.leader.actor, "tow", "in_hail:0-10", null, 20000);
  });

  it("المشرف يحدد المسافة فيأخذ البند سعر شريحتها، والشريحة بلا سعر تبقى طلب تسعير", async () => {
    const customer = await newCustomer(t);
    const id = await submitTow(customer, null);
    expect((await requestRow(id)).total).toBeNull();

    const unknown = await errorOf(t.run(team.supervisor.actor, "select public.order_set_tow_band($1, 'nope')", [id]));
    expect(unknown.message).toBe("unknown_item");

    await t.run(team.supervisor.actor, "select public.order_set_tow_band($1, 'in_hail:10-30')", [id]);
    expect((await requestRow(id)).total).toBeNull();
    const open = await t.query<{ item_ref: string }>("select item_ref from public.price_requests where request_id = $1 and status = 'open'", [id]);
    expect(open).toEqual([{ item_ref: "in_hail:10-30" }]);

    await t.run(team.supervisor.actor, "select public.order_set_tow_band($1, 'in_hail:0-10')", [id]);
    const row = await requestRow(id);
    expect(row.total).toBe(20000);
    expect(row.details).toContainEqual({ label: "المسافة", value: "داخل حائل حتى 10 كم" });
    expect(await t.query("select 1 from public.price_requests where request_id = $1 and status = 'open'", [id])).toHaveLength(0);

    await t.run(team.supervisor.actor, "select public.order_approve($1, 'cash')", [id]);
    const late = await errorOf(t.run(team.supervisor.actor, "select public.order_set_tow_band($1, 'in_hail:10-30')", [id]));
    expect(late.message).toBe("stage_mismatch");
  });

  it("بيانات السائق تُحفظ في تفاصيل الطلب وتُحدَّث بلا تكرار", async () => {
    const customer = await newCustomer(t);
    const id = await submitTow(customer, "in_hail:0-10");
    const bad = await errorOf(t.run(team.supervisor.actor, "select public.order_set_tow_driver($1, 'سائق', '123')", [id]));
    expect(bad.message).toBe("phone_required");
    await t.run(team.supervisor.actor, "select public.order_set_tow_driver($1, 'سائق تجربة', '0500000009', 'أ ب ج 1234')", [id]);
    await t.run(team.supervisor.actor, "select public.order_set_tow_driver($1, 'سائق ثاني', '0500000008')", [id]);
    const details = (await requestRow(id)).details;
    expect(details.filter((d) => d.label === "السائق")).toEqual([{ label: "السائق", value: "سائق ثاني" }]);
    expect(details.filter((d) => d.label === "جوال السائق")).toEqual([{ label: "جوال السائق", value: "0500000008" }]);
    expect(details.some((d) => d.label === "لوحة السطحة")).toBe(false);
    expect(details).toContainEqual({ label: "المشكلة", value: "ما تشتغل" });

    const part = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const wrongKind = await errorOf(t.run(team.supervisor.actor, "select public.order_set_tow_driver($1, 'سائق', '0500000009')", [part.id]));
    expect(wrongKind.message).toBe("invalid_kind");
  });
});

describe("تنبيه الهامش للمشرف: علم واحد بلا تكلفة (القرار 13)", () => {
  it("بلا حد لا تنبيه، ومع الحد يرجع true لطلب فيه بند قليل الهامش، والمشرف لا يقرأ التكلفة", async () => {
    await setGeneralPrice(t, team.leader.actor, "part", "horn", "agency", 10000);
    const price = (await t.query<{ id: string }>("select id from public.prices where item_type = 'part' and item_ref = 'horn' and grade = 'agency' and generation_id is null"))[0].id;
    await t.run(team.leader.actor, "select public.set_cost($1, 9500)", [price]);

    const customer = await newCustomer(t);
    const low = await submitPartOrder(t, customer, { items: [{ item_ref: "horn" }], fulfillment: "pickup" });
    const fine = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });

    const flag = async (actor: Actor, id: string) => (await t.run<{ low: boolean }>(actor, "select public.order_margin_low($1) as low", [id]))[0].low;
    expect(await flag(team.supervisor.actor, low.id)).toBe(false);

    await t.query("insert into public.settings (key, value) values ('margin_alert_percent', '10') on conflict (key) do update set value = excluded.value");
    try {
      expect(await flag(team.supervisor.actor, low.id)).toBe(true);
      expect(await flag(team.supervisor.actor, fine.id)).toBe(false);
      expect(await flag(team.viewer.actor, low.id)).toBe(true);
      // سعر الشراء المسجّل للبند يغلب تكلفة جدول الأسعار
      const item = (await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [low.id]))[0].id;
      await t.run(team.leader.actor, "insert into public.request_item_costs (request_item_id, purchase_cost) values ($1, 5000)", [item]);
      expect(await flag(team.supervisor.actor, low.id)).toBe(false);
    } finally {
      await t.query("delete from public.settings where key = 'margin_alert_percent'");
    }

    expect(await t.run(team.supervisor.actor, "select * from public.price_costs")).toHaveLength(0);
    const customerCall = await errorOf(t.run(customer.actor, "select public.order_margin_low($1)", [low.id]));
    expect(customerCall.message).toBe("forbidden");
    const anon = await errorOf(t.run({ role: "anon" }, "select public.order_margin_low($1)", [low.id]));
    expect(anon.message).toMatch(/permission denied/);
  });
});

describe("ما تعتمد عليه صفحة الطلب من الدوال القائمة وRLS", () => {
  it("واتساب: فتح الرسالة يُسجَّل بمن فتحها ولا يبدأ مهلة الدفع، و«أرسلتها» يبدؤها", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.order_approve($1, 'full', 'hail')", [req.id]);
    const opened = await t.run<{ id: string; opened_by: string; sent_at: string | null }>(
      team.supervisor.actor,
      "select id, opened_by, sent_at from public.mark_message_opened($1, 'approved_online', 'نص الرسالة')",
      [req.id],
    );
    expect(opened[0]).toMatchObject({ opened_by: team.supervisor.id, sent_at: null });
    expect((await requestRow(req.id)).payment_link_sent_at).toBeNull();

    await t.run(team.supervisor.actor, "select public.mark_payment_link_sent($1, $2)", [req.id, opened[0].id]);
    expect((await requestRow(req.id)).payment_link_sent_at).not.toBeNull();
    const sent = await t.query<{ sent_by: string }>("select sent_by from public.notifications where id = $1", [opened[0].id]);
    expect(sent[0].sent_by).toBe(team.supervisor.id);
  });

  it("الاسترداد بصلاحيته: المشرف بلا الاسترداد يُرفض نداؤه المباشر، وصاحبها يسترد", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.order_approve($1, 'full', 'hail')", [req.id]);
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 45000, 'REF-ORD-1')", [req.id]);
    expect(await requestRow(req.id)).toMatchObject({ stage: "paid", payment_status: "paid" });
    const dup = await errorOf(t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 100, 'REF-ORD-1')", [req.id]));
    expect(dup.message).toBe("duplicate_reference");
    // الطلب مدفوع كاملاً: دفعة أخرى بمرجع جديد تتجاوز الإجمالي فتُرفض ولا تُسجَّل
    const over = await errorOf(t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', 100, 'REF-ORD-2')", [req.id]));
    expect(over.message).toBe("amount_exceeds_due");
    expect(await t.query("select id from public.payments where request_id = $1", [req.id])).toHaveLength(1);

    const denied = await errorOf(t.run(team.supervisor.actor, "select public.refund_payment($1, 45000, 'طلب العميل')", [req.id]));
    expect(denied).toMatchObject({ message: "forbidden", code: "42501", detail: "refund" });
    await t.run(refunder.actor, "select public.refund_payment($1, 45000, 'طلب العميل')", [req.id]);
    expect((await requestRow(req.id)).payment_status).toBe("refunded");
  });

  it("المطابقة لكل بند والملاحظات والكشفية بتحديث مباشر بصلاحية الاعتماد، ومن لا يملكها لا يكتب", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const item = (await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [req.id]))[0].id;

    await t.run(team.supervisor.actor, "update public.request_items set part_number = $2, alternatives = $3, brand = $4 where id = $1", [
      item,
      "28100-0H110",
      ["28100-0H111"],
      "دنسو",
    ]);
    const matched = await t.query<{ matched_by: string; matched_at: string | null; part_number: string }>(
      "select matched_by, matched_at, part_number from public.request_items where id = $1",
      [item],
    );
    expect(matched[0]).toMatchObject({ matched_by: team.supervisor.id, part_number: "28100-0H110" });
    expect(matched[0].matched_at).not.toBeNull();

    const blocked = await t.run(team.viewer.actor, "update public.request_items set brand = 'x' where id = $1 returning id", [item]);
    expect(blocked).toHaveLength(0);
    const price = await errorOf(t.run(team.supervisor.actor, "update public.request_items set unit_price = 1 where id = $1", [item]));
    expect(price.message).toMatch(/permission denied/);

    await t.run(team.supervisor.actor, "insert into public.request_notes (request_id, body, author) values ($1, 'العميل يفضّل الاتصال مساءً', $2)", [
      req.id,
      team.supervisor.id,
    ]);
    const forged = await errorOf(
      t.run(team.supervisor.actor, "insert into public.request_notes (request_id, body, author) values ($1, 'x', $2)", [req.id, team.viewer.id]),
    );
    expect(forged.message).toMatch(/row-level security/);
    expect(await t.run(customer.actor, "select * from public.request_notes where request_id = $1", [req.id])).toHaveLength(0);
  });

  it("وثيقة الصيانة: تتولد عند تسليم الحجز بقراءات الكشفية المحفوظة، وطلب القطعة المستلمة بلا وثيقة", async () => {
    const [day] = await workDays(1, 9);
    const customer = await newCustomer(t);
    const booking = await submitBooking(customer, day, "16:30");
    await t.run(team.supervisor.actor, "select public.order_approve($1, 'cash')", [booking]);
    for (const [from, to] of [["confirmed", "prep"], ["prep", "install"], ["install", "ready"]]) {
      await t.run(team.supervisor.actor, "select public.transition_request($1, $2, $3)", [booking, from, to]);
    }
    const kashfiya = {
      electrical_readings: [{ label: "صحة البطارية", before: "64%", after: "64%" }],
      alignment_readings: [],
      photos: [
        { key: "before", label: "قبل", image_url: null },
        { key: "after", label: "بعد", image_url: null },
      ],
    };
    await t.run(team.supervisor.actor, "update public.requests set kashfiya = $2::jsonb where id = $1", [booking, JSON.stringify(kashfiya)]);
    await t.run(team.supervisor.actor, "select public.transition_request($1, 'ready', 'delivered')", [booking]);

    const code = (await requestRow(booking)).code;
    const docs = await t.run<{ number: string; token: string; electrical_readings: unknown[]; warranty_items: { item: string }[] }>(
      team.supervisor.actor,
      "select number, token, electrical_readings, warranty_items from public.maintenance_documents where request_id = $1 and status = 'valid'",
      [booking],
    );
    expect(docs).toHaveLength(1);
    expect(docs[0].number).toBe(`TD-K-${code.slice(3)}`);
    expect(docs[0].electrical_readings).toEqual(kashfiya.electrical_readings);
    expect(docs[0].warranty_items.length).toBeGreaterThan(0);
    const publicDoc = await t.run<{ d: { number: string } | null }>({ role: "anon" }, "select public.token_document($1) as d", [docs[0].token]);
    expect(publicDoc[0].d?.number).toBe(docs[0].number);

    const part = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.order_approve($1, 'cash', 'hail')", [part.id]);
    for (const [from, to] of [["confirmed", "prep"], ["prep", "ready"], ["ready", "delivered"]]) {
      await t.run(team.supervisor.actor, "select public.transition_request($1, $2, $3)", [part.id, from, to]);
    }
    expect(await t.query("select 1 from public.maintenance_documents where request_id = $1", [part.id])).toHaveLength(0);
  });
});

describe("قوالب الرسائل الناقصة (الملحق ب 11)", () => {
  it("صفوف الترحيل تطابق ORDER_TEMPLATE_ROWS حرفياً، وقوالب البذرة باقية", async () => {
    const rows = await t.query<{ key: string; name: string; body: string; sort: number }>(
      "select key, name, body, sort from public.message_templates where key = any($1) order by sort",
      [ORDER_TEMPLATE_ROWS.map((r) => r.key)],
    );
    expect(rows).toEqual(ORDER_TEMPLATE_ROWS.map((r) => ({ ...r })));
    const seed = await t.query<{ key: string }>("select key from public.message_templates where key in ('approved_online', 'approved_cash', 'ready_for_pickup')");
    expect(seed).toHaveLength(3);
    // إضافتها لا تُكتب في سجل النشاط ولا نسخ المحتوى (بذرة)
    expect(await t.query("select 1 from public.content_versions where table_name = 'message_templates'")).toHaveLength(0);
  });

  it("رسائل الشحن فيها السطر الثابت، ولا قالب يذكر سعراً أو مدة", async () => {
    for (const row of ORDER_TEMPLATE_ROWS) {
      expect(row.body, row.key).not.toMatch(/\d+\s*(ر\.س|يوم|أيام|ساعة)/);
      expect(/[\u0660-\u0669]/.test(row.body), row.key).toBe(false);
    }
    for (const key of ["at_pickup_point", "at_freight_office"]) {
      expect(ORDER_TEMPLATE_ROWS.find((r) => r.key === key)?.body).toContain("روابط الدفع ما تجيك إلا من رقمنا، وما نطلب منك أي مبلغ عند التسليم");
    }
  });
});
