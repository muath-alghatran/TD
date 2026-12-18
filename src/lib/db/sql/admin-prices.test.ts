/**
 * الأسعار في لوحة التحكم (برومت v3.0 §5.4، والقرارات 3 و5 و13، ومعايير القبول «قفل السعر» و«سعر الشراء»):
 * دوال 20261216120300_admin_prices.sql (set_model_price وset_tow_bands وrequest_margin_alerts)، والمشرف لا
 * يصل للتكلفة لا بالجدول ولا بالدوال ولا بالسجل، والطلب المعتمد لا يتغير سعره بأي تغيير في الأسعار.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { createTeam, errorOf, newCustomer, setGeneralPrice, submitPartOrder, idempotencyKey, CONSENT, type Team } from "./fixtures";

const LC = "toyota-land-cruiser";
const LC_J200 = "toyota-land-cruiser-j200";
const LC_J300 = "toyota-land-cruiser-j300";

let t: TestDb;
let team: Team;

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

async function priceOf(itemRef: string, grade: string | null, generationId: string | null, itemType = "part") {
  const rows = await t.query<{ id: string; price: number | null; warranty_months: number | null; available: boolean | null }>(
    `select id, price, warranty_months, available from public.prices
     where item_type = $1 and item_ref = $2 and grade is not distinct from $3 and generation_id is not distinct from $4`,
    [itemType, itemRef, grade, generationId],
  );
  return rows[0] ?? null;
}

describe("set_model_price: «طبّق على كل أجيال الموديل»", () => {
  it("السعر نفسه لكل أجيال الموديل دفعة واحدة، بسجل يدوي ومعرّف دفعة واحد، والتكلفة لا تمر منها", async () => {
    const n = await t.run<{ n: number }>(team.leader.actor, "select public.set_model_price('part', 'alternator', 'agency', $1, $2::jsonb) as n", [
      LC,
      JSON.stringify({ price: 130000, warranty_months: 12, cost: 1 }),
    ]);
    expect(n[0].n).toBe(2);
    expect(await priceOf("alternator", "agency", LC_J200)).toMatchObject({ price: 130000, warranty_months: 12 });
    expect(await priceOf("alternator", "agency", LC_J300)).toMatchObject({ price: 130000, warranty_months: 12 });

    const history = await t.query<{ generation_id: string; field: string; source: string; batch_id: string | null; actor: string }>(
      "select generation_id, field, source, batch_id, actor from public.price_history where item_ref = 'alternator' and generation_id like 'toyota-land-cruiser-j%' order by id",
    );
    expect(history.map((h) => `${h.generation_id}:${h.field}`).sort()).toEqual(
      [`${LC_J200}:price`, `${LC_J200}:warranty_months`, `${LC_J300}:price`, `${LC_J300}:warranty_months`].sort(),
    );
    expect(new Set(history.map((h) => h.batch_id)).size).toBe(1);
    expect(history[0].batch_id).not.toBeNull();
    expect(history.every((h) => h.source === "manual" && h.actor === team.leader.id)).toBe(true);
    const costs = await t.query("select * from public.price_costs pc join public.prices p on p.id = pc.price_id where p.item_ref = 'alternator'");
    expect(costs).toHaveLength(0);

    // السعر يصل للعميل بجيله
    const seen = await t.run<{ price: number; scope: string }>({ role: "anon" }, "select price, scope from public.resolve_price('part', 'alternator', 'agency', $1)", [LC_J300]);
    expect(seen[0]).toEqual({ price: 130000, scope: "generation" });
  });

  it("المشرف والقائد بلا aal2 يُرفضان، والموديل المجهول أو بلا أجيال أو نوع البند غير المناسب برسالته", async () => {
    for (const actor of [team.supervisor.actor, team.viewer.actor, team.leader.actorAal1]) {
      const err = await errorOf(t.run(actor, "select public.set_model_price('part', 'alternator', 'agency', $1, '{\"price\": 1}'::jsonb)", [LC]));
      expect(err.message).toBe("forbidden");
    }
    expect((await priceOf("alternator", "agency", LC_J200))?.price).toBe(130000);
    const unknown = await errorOf(t.run(team.leader.actor, "select public.set_model_price('part', 'alternator', 'agency', 'no-such-model', '{\"price\": 1}'::jsonb)"));
    expect(unknown.message).toBe("unknown_vehicle");
    const noGen = await errorOf(t.run(team.leader.actor, "select public.set_model_price('part', 'alternator', 'agency', 'toyota-fortuner', '{\"price\": 1}'::jsonb)"));
    expect(noGen.message).toBe("no_generations");
    const keySet = await errorOf(t.run(team.leader.actor, "select public.set_model_price('key_set', 'x', null, $1, '{\"price\": 1}'::jsonb)", [LC]));
    expect(keySet.message).toBe("invalid_item_type");
    const badPart = await errorOf(t.run(team.leader.actor, "select public.set_model_price('part', 'no_such_part', 'agency', $1, '{\"price\": 1}'::jsonb)", [LC]));
    expect(badPart.message).toBe("unknown_item");
    // كلها أو لا شيء: الخطأ في جيل لا يترك سعراً في غيره
    const noGrade = await errorOf(t.run(team.leader.actor, "select public.set_model_price('part', 'starter', null, $1, '{\"price\": 1}'::jsonb)", [LC]));
    expect(noGrade.message).toBe("grade_required");
    expect(await priceOf("starter", null, LC_J200)).toBeNull();
  });
});

describe("set_tow_bands: شرائح السطحة", () => {
  const BANDS = [
    { key: "in_hail:0-10", label: "داخل حائل حتى 10 كم", scope: "inside", km_from: 0, km_to: 10 },
    { key: "in_hail:10-plus", label: "داخل حائل فوق 10 كم", scope: "inside", km_from: 10, km_to: null },
    { key: "out_hail:0-50", label: "خارج حائل حتى 50 كم", scope: "outside", km_from: 0, km_to: 50, extra: "يُهمل" },
  ];

  it("القائد يعرّفها، والموقع يقرؤها، وسعر الشريحة بمفتاحها", async () => {
    const out = await t.run<{ b: unknown[] }>(team.leader.actor, "select public.set_tow_bands($1::jsonb) as b", [JSON.stringify(BANDS)]);
    expect(out[0].b).toEqual(BANDS.map(({ key, label, scope, km_from, km_to }) => ({ key, label, scope, km_from, km_to })));
    const pub = await t.run<{ v: unknown[] }>({ role: "anon" }, "select public.public_setting('tow_bands') as v");
    expect(pub[0].v).toHaveLength(3);
    await setGeneralPrice(t, team.leader.actor, "tow", "in_hail:0-10", null, 15000);
    await setGeneralPrice(t, team.leader.actor, "tow", "out_hail:0-50", null, 40000);
    expect((await priceOf("in_hail:0-10", null, null, "tow"))?.price).toBe(15000);
    // التعديل يُسجَّل في النشاط بالقيمة قبل وبعد (محفّز الإعدادات)
    const audit = await t.query<{ n: number }>("select count(*)::int as n from public.activity_log where entity = 'settings' and entity_id = 'tow_bands'");
    expect(audit[0].n).toBeGreaterThan(0);
  });

  it("المكرر والمتداخل و«فأكثر» قبل غيرها والشكل الخاطئ تُرفض، ولا يتغير الإعداد", async () => {
    const cases: [unknown, string][] = [
      [[BANDS[0], { ...BANDS[1], key: BANDS[0].key }], "invalid_tow_bands"],
      [[BANDS[0], { ...BANDS[1], km_from: 5 }], "tow_bands_overlap"],
      [[{ ...BANDS[0], km_to: null }, { ...BANDS[1], km_from: 20, km_to: 30 }], "tow_bands_overlap"],
      [[{ ...BANDS[0], scope: "city" }], "invalid_tow_bands"],
      [[{ ...BANDS[0], km_to: 0 }], "invalid_tow_bands"],
      [[{ ...BANDS[0], km_from: 1.5 }], "invalid_tow_bands"],
      [[{ ...BANDS[0], label: "  " }], "invalid_tow_bands"],
      [[{ ...BANDS[0], key: "Bad Key" }], "invalid_tow_bands"],
      [{ not: "array" }, "invalid_tow_bands"],
    ];
    for (const [bands, message] of cases) {
      const err = await errorOf(t.run(team.leader.actor, "select public.set_tow_bands($1::jsonb)", [JSON.stringify(bands)]));
      expect(err.message, JSON.stringify(bands)).toBe(message);
    }
    const now = await t.query<{ value: unknown[] }>("select value from public.settings where key = 'tow_bands'");
    expect(now[0].value).toHaveLength(3);
  });

  it("المشرف يُرفض، وحذف شريحة يمسح سعرها بسجل، ومفتاحها لا يُسعَّر بعدها", async () => {
    const sup = await errorOf(t.run(team.supervisor.actor, "select public.set_tow_bands('[]'::jsonb)"));
    expect(sup.message).toBe("forbidden");
    const direct = await t.run(team.supervisor.actor, "update public.settings set value = '[]' where key = 'tow_bands' returning key");
    expect(direct).toHaveLength(0);

    await t.run(team.leader.actor, "select public.set_tow_bands($1::jsonb)", [JSON.stringify([BANDS[1], BANDS[2]])]);
    expect(await priceOf("in_hail:0-10", null, null, "tow")).toMatchObject({ price: null, warranty_months: null, available: null });
    expect((await priceOf("out_hail:0-50", null, null, "tow"))?.price).toBe(40000);
    const logged = await t.query<{ old_value: number; new_value: number | null; actor: string }>(
      "select old_value, new_value, actor from public.price_history where item_type = 'tow' and item_ref = 'in_hail:0-10' and field = 'price' order by id desc limit 1",
    );
    expect(logged[0]).toEqual({ old_value: 15000, new_value: null, actor: team.leader.id });
    const gone = await errorOf(t.run(team.leader.actor, "select public.set_price('tow', 'in_hail:0-10', null, null, '{\"price\": 1}'::jsonb)"));
    expect(gone.message).toBe("unknown_item");
  });
});

describe("سعر الشراء: المشرف لا يصل للتكلفة", () => {
  it("لا بالجدول ولا بالدوال ولا بالسجل، والقائد يصل", async () => {
    await setGeneralPrice(t, team.leader.actor, "part", "coil", "agency", 20000);
    const price = await priceOf("coil", "agency", null);
    await t.run(team.leader.actor, "select public.set_cost($1, 12000)", [price!.id]);

    for (const actor of [team.supervisor.actor, team.viewer.actor]) {
      // الجدول: لا صفوف، ولا كتابة
      expect(await t.run(actor, "select * from public.price_costs")).toHaveLength(0);
      expect((await errorOf(t.run(actor, "insert into public.price_costs (price_id, cost) values ($1, 1)", [price!.id]))).code).toBe("42501");
      expect((await errorOf(t.run(actor, "update public.price_costs set cost = 1 where price_id = $1", [price!.id]))).code).toBe("42501");
      // السجل: صفوف السعر نعم، والتكلفة لا
      const history = await t.run<{ field: string }>(actor, "select field from public.price_history where item_ref = 'coil'");
      expect(history.length).toBeGreaterThan(0);
      expect(history.some((h) => h.field === "cost")).toBe(false);
      // الدوال: الكتابة ممنوعة، والداخلية بلا صلاحية تنفيذ
      expect((await errorOf(t.run(actor, "select public.set_cost($1, 1)", [price!.id]))).message).toBe("forbidden");
      expect((await errorOf(t.run(actor, "select public.set_cost($1, null)", [price!.id]))).message).toBe("forbidden");
      const batch = await errorOf(
        t.run(actor, "select public.apply_price_batch($1::jsonb)", [JSON.stringify([{ item_type: "part", item_ref: "coil", grade: "agency", generation_id: null, cost: 1 }])]),
      );
      expect(batch.message).toBe("forbidden");
      const internal = await errorOf(
        t.run(actor, "select public._set_price_row('part', 'coil', 'agency', null, '{\"cost\": 1}'::jsonb, 'manual', null)"),
      );
      expect(internal.code).toBe("42501");
      // set_price يتجاهل التكلفة حتى للقائد، فلا طريق لها إلا set_cost
      expect((await errorOf(t.run(actor, "select public.set_price('part', 'coil', 'agency', null, '{\"cost\": 1}'::jsonb)"))).message).toBe("forbidden");
    }
    const leaderCost = await t.run<{ cost: number }>(team.leader.actor, "select cost from public.price_costs where price_id = $1", [price!.id]);
    expect(leaderCost[0].cost).toBe(12000);
    const leaderHistory = await t.run<{ new_value: number }>(team.leader.actor, "select new_value from public.price_history where item_ref = 'coil' and field = 'cost'");
    expect(leaderHistory.map((h) => h.new_value)).toEqual([12000]);
    // القائد بلا aal2 لا يقرأ التكلفة ولا يكتبها
    expect(await t.run(team.leader.actorAal1, "select * from public.price_costs")).toHaveLength(0);
    expect((await errorOf(t.run(team.leader.actorAal1, "select public.set_cost($1, 1)", [price!.id]))).message).toBe("forbidden");
    // set_price بالتكلفة من القائد لا يغيّرها
    await t.run(team.leader.actor, "select public.set_price('part', 'coil', 'agency', null, '{\"cost\": 1}'::jsonb)");
    expect((await t.query<{ cost: number }>("select cost from public.price_costs where price_id = $1", [price!.id]))[0].cost).toBe(12000);
    // ولا في Realtime: المنشور جدول الطلبات وحده
    const published = await t.query<{ tablename: string }>("select tablename from pg_publication_tables where pubname = 'supabase_realtime'");
    expect(published.map((p) => p.tablename)).not.toContain("price_costs");
  });

  it("تنبيه الهامش: بلا حد لا تنبيه، ومع الحد معرّفات البنود وحدها بلا تكلفة", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "coil" }, { item_ref: "alternator", generation_id: LC_J200, vehicle_slug: LC }], fulfillment: "pickup" });
    const items = await t.query<{ id: string; item_ref: string }>("select id, item_ref from public.request_items where request_id = $1 order by sort", [req.id]);

    expect((await t.run<{ a: unknown }>(team.viewer.actor, "select public.request_margin_alerts($1) as a", [req.id]))[0].a).toEqual([]);

    await t.exec("update public.settings set value = '45' where key = 'margin_alert_percent'");
    try {
      // الشمعة 20000 بتكلفة 12000: هامش 40% أقل من 45%
      const alerts = await t.run<{ a: unknown }>(team.viewer.actor, "select public.request_margin_alerts($1) as a", [req.id]);
      expect(alerts[0].a).toEqual([items[0].id]);
      expect(JSON.stringify(alerts[0].a)).not.toMatch(/12000|cost/);

      // سعر الشراء المسجّل للبند يغلب تكلفة صف السعر: الدينمو 130000 بتكلفة شراء 60000 (هامش 54%) ثم 100000 (23%)
      await t.run(team.leader.actor, "insert into public.request_item_costs (request_item_id, purchase_cost) values ($1, 60000)", [items[1].id]);
      expect((await t.run<{ a: string[] }>(team.supervisor.actor, "select public.request_margin_alerts($1) as a", [req.id]))[0].a).toEqual([items[0].id]);
      await t.run(team.leader.actor, "update public.request_item_costs set purchase_cost = 100000 where request_item_id = $1", [items[1].id]);
      expect((await t.run<{ a: string[] }>(team.supervisor.actor, "select public.request_margin_alerts($1) as a", [req.id]))[0].a).toEqual([items[0].id, items[1].id]);
    } finally {
      await t.exec("update public.settings set value = 'null' where key = 'margin_alert_percent'");
    }
    // الزائر والعميل لا ينادونها
    expect((await errorOf(t.run({ role: "anon" }, "select public.request_margin_alerts($1)", [req.id]))).code).toBe("42501");
    expect((await errorOf(t.run(customer.actor, "select public.request_margin_alerts($1)", [req.id]))).message).toBe("forbidden");
  });
});

describe("لا تمس الأسعار طلباً معتمداً", () => {
  it("الطلب المعتمد يبقى بسعره بعد set_price وset_model_price وset_tow_bands، وغير المعتمد ببند بلا سعر يتسعّر", async () => {
    await setGeneralPrice(t, team.leader.actor, "part", "alternator", "first", 70000);
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, {
      items: [{ item_ref: "alternator", grade: "first", generation_id: LC_J200, vehicle_slug: LC }],
      fulfillment: "fit",
    });
    expect(req.total).toBe(70000);
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'cash', 'hail')", [req.id]);

    // سطحة معتمدة بشريحتها
    const towCustomer = await newCustomer(t);
    const towRows = await t.run<{ id: string; total: number | null }>(towCustomer.actor, "select id, total from public.submit_order($1::jsonb)", [
      JSON.stringify({
        idempotency_key: idempotencyKey(),
        kind: "tow",
        customer_name: "عميل تجربة",
        service_key: "tow",
        service_label: "سطحة",
        items: [{ item_type: "tow", item_ref: "out_hail:0-50", quantity: 1 }],
        consent: CONSENT,
      }),
    ]);
    expect(towRows[0].total).toBe(40000);
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'cash')", [towRows[0].id]);

    // طلب لم يُعتمد ببند بلا سعر: طلب تسعير مفتوح
    const waiting = await submitPartOrder(t, await newCustomer(t), { items: [{ item_ref: "starter", grade: "first" }], fulfillment: "pickup" });
    expect(waiting.total).toBeNull();

    await t.run(team.leader.actor, "select public.set_price('part', 'alternator', 'first', null, '{\"price\": 99000}'::jsonb)");
    await t.run(team.leader.actor, "select public.set_price('part', 'alternator', 'first', $1, '{\"price\": 150000}'::jsonb)", [LC_J200]);
    await t.run(team.leader.actor, "select public.set_model_price('part', 'alternator', 'first', $1, '{\"price\": 160000}'::jsonb)", [LC]);
    await t.run(team.leader.actor, "select public.set_tow_bands('[]'::jsonb)");
    await t.run(team.leader.actor, "select public.set_price('part', 'starter', 'first', null, '{\"price\": 30000}'::jsonb)");

    const approved = await t.query<{ unit_price: number; total: number; amount: number; snap: number }>(
      `select i.unit_price, r.total, r.amount, (r.approval_snapshot -> 'items' -> 0 ->> 'unit_price')::int as snap
       from public.request_items i join public.requests r on r.id = i.request_id where r.id = $1`,
      [req.id],
    );
    expect(approved[0]).toEqual({ unit_price: 70000, total: 70000, amount: 70000, snap: 70000 });
    const tow = await t.query<{ unit_price: number; total: number }>(
      "select i.unit_price, r.total from public.request_items i join public.requests r on r.id = i.request_id where r.id = $1",
      [towRows[0].id],
    );
    expect(tow[0]).toEqual({ unit_price: 40000, total: 40000 });

    const priced = await t.query<{ unit_price: number; total: number }>(
      "select i.unit_price, r.total from public.request_items i join public.requests r on r.id = i.request_id where r.id = $1",
      [waiting.id],
    );
    expect(priced[0]).toEqual({ unit_price: 30000, total: 30000 });
  });
});
