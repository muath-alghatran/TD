/**
 * الأسعار والتكاليف (البرومت القرارات 3 و4 و5 و13، و§5.4، ومعايير القبول §8): قفل السعر من الخادم وRLS،
 * وسعر الشراء للقائد وحده، والقائد بلا aal2 لا يكتب، والتخصيص لجيل، والسجل، واستيراد Excel دفعة واحدة.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { createTeam, errorOf, newCustomer, setGeneralPrice, submitPartOrder, type Team } from "./fixtures";

const LC_GEN = "toyota-land-cruiser-j200";
const LC_GEN_NEW = "toyota-land-cruiser-j300";

let t: TestDb;
let team: Team;

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

describe("قفل السعر", () => {
  it("محاولة تعديل سعر من حساب مشرف تُرفض من الخادم وRLS", async () => {
    await setGeneralPrice(t, team.leader.actor, "part", "alternator", "agency", 60000);
    const direct = await errorOf(
      t.run(team.supervisor.actor, "update public.prices set price = 1 where item_type = 'part' and item_ref = 'alternator'"),
    );
    expect(direct.code).toBe("42501");
    const insert = await errorOf(
      t.run(team.supervisor.actor, "insert into public.prices (item_type, item_ref, grade, price) values ('part', 'coil', 'agency', 1)"),
    );
    expect(insert.code).toBe("42501");
    const rpc = await errorOf(
      t.run(team.supervisor.actor, "select public.set_price('part', 'alternator', 'agency', null, '{\"price\": 1}'::jsonb)"),
    );
    expect(rpc.message).toBe("forbidden");
    const batch = await errorOf(
      t.run(team.supervisor.actor, "select public.apply_price_batch($1::jsonb)", [
        JSON.stringify([{ item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null, price: 1 }]),
      ]),
    );
    expect(batch.message).toBe("forbidden");
    const price = await t.query<{ price: number }>("select price from public.prices where item_type = 'part' and item_ref = 'alternator' and grade = 'agency' and generation_id is null");
    expect(price[0].price).toBe(60000);
    // الرسوم والإعدادات كذلك للقائد وحده
    const fees = await errorOf(t.run(team.supervisor.actor, "insert into public.fee_zones (id, name) values ('x', 'x')"));
    expect(fees.message).toMatch(/row-level security/);
    const setting = await t.run(team.supervisor.actor, "update public.settings set value = 'false' where key = 'show_prices' returning key");
    expect(setting).toHaveLength(0);
  });

  it("القائد بلا aal2 لا يكتب الأسعار ولا يقرأ التكلفة", async () => {
    const err = await errorOf(
      t.run(team.leader.actorAal1, "select public.set_price('part', 'starter', 'agency', null, '{\"price\": 100}'::jsonb)"),
    );
    expect(err.message).toBe("forbidden");
    const flags = await t.run<{ is_staff: boolean; is_leader: boolean }>(team.leader.actorAal1, "select public.is_staff(), public.is_leader()");
    expect(flags[0]).toEqual({ is_staff: false, is_leader: false });
    const ok = await t.run<{ is_leader: boolean }>(team.leader.actor, "select public.is_leader()");
    expect(ok[0].is_leader).toBe(true);
  });

  it("الصلاحيات غير القابلة للمنح لا تُمنح لمشرف", async () => {
    const err = await errorOf(
      t.run(team.leader.actor, "insert into public.staff_permissions (staff_id, permission_key) values ($1, 'prices')", [team.viewer.id]),
    );
    expect(err.message).toBe("permission_not_grantable");
    const perms = await t.run<{ has: boolean }>(team.supervisor.actor, "select public.has_permission('prices') as has");
    expect(perms[0].has).toBe(false);
  });
});

describe("التسعير بالجيل", () => {
  it("سعر عام لدينمو وكالة وتخصيص لجيل لاندكروزر: كل عميل يرى سعر جيله، والمشرف يراهما", async () => {
    await t.run(team.leader.actor, "select public.set_price('part', 'alternator', 'agency', $1, $2::jsonb)", [
      LC_GEN,
      JSON.stringify({ price: 85000, warranty_months: 12 }),
    ]);
    const specific = await t.run<{ price: number; scope: string; warranty_months: number }>(
      { role: "anon" },
      "select price, scope, warranty_months from public.resolve_price('part', 'alternator', 'agency', $1)",
      [LC_GEN],
    );
    expect(specific[0]).toEqual({ price: 85000, scope: "generation", warranty_months: 12 });
    const general = await t.run<{ price: number; scope: string }>(
      { role: "anon" },
      "select price, scope from public.resolve_price('part', 'alternator', 'agency', $1)",
      [LC_GEN_NEW],
    );
    expect(general[0]).toEqual({ price: 60000, scope: "general" });
    const both = await t.run<{ generation_id: string | null; price: number }>(
      team.viewer.actor,
      "select generation_id, price from public.prices where item_type = 'part' and item_ref = 'alternator' and grade = 'agency' order by generation_id nulls first",
    );
    expect(both).toEqual([
      { generation_id: null, price: 60000 },
      { generation_id: LC_GEN, price: 85000 },
    ]);
  });

  it("إطفاء «إظهار الأسعار» يخفي السعر عن الزائر ويبقيه للموظف", async () => {
    await t.exec("update public.settings set value = 'false' where key = 'show_prices'");
    try {
      const anon = await t.run<{ price: number | null }>({ role: "anon" }, "select price from public.resolve_price('part', 'alternator', 'agency', null)");
      expect(anon[0].price).toBeNull();
      const staff = await t.run<{ price: number | null }>(team.viewer.actor, "select price from public.resolve_price('part', 'alternator', 'agency', null)");
      expect(staff[0].price).toBe(60000);
    } finally {
      await t.exec("update public.settings set value = 'true' where key = 'show_prices'");
    }
  });

  it("الضمان من جدول الضمان حين لا يحدده صف السعر", async () => {
    await t.run(team.leader.actor, "update public.warranty_rules set months = 6 where category_key = 'electrical' and grade_key = 'first'");
    await setGeneralPrice(t, team.leader.actor, "part", "starter", "first", 30000);
    const r = await t.run<{ warranty_months: number }>({ role: "anon" }, "select warranty_months from public.resolve_price('part', 'starter', 'first', null)");
    expect(r[0].warranty_months).toBe(6);
    // مدد الضمان للقائد فقط
    const sup = await t.run(team.supervisor.actor, "update public.warranty_rules set months = 1 where category_key = 'electrical' and grade_key = 'first' returning months");
    expect(sup).toHaveLength(0);
  });
});

describe("سعر الشراء", () => {
  it("المشرف لا يصل للتكلفة: لا price_costs ولا request_item_costs ولا shipment_costs ولا سجلها", async () => {
    const price = await t.query<{ id: string }>("select id from public.prices where item_type = 'part' and item_ref = 'alternator' and grade = 'agency' and generation_id is null");
    await t.run(team.leader.actor, "select public.set_cost($1, 41000)", [price[0].id]);
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "alternator" }], fulfillment: "pickup" });
    const item = await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [req.id]);
    await t.run(team.leader.actor, "insert into public.request_item_costs (request_item_id, purchase_cost, supplier_code) values ($1, 40000, 'SUP1')", [item[0].id]);
    await t.exec(`
      insert into public.shipments (id, kind, origin_id, carrier_name, tracking_number) values ('00000000-0000-4000-8000-0000000000aa', 'restock', 'riyadh', 'نقل', 'R-1');
      insert into public.shipment_costs (shipment_id, cost) values ('00000000-0000-4000-8000-0000000000aa', 15000);
    `);

    for (const table of ["price_costs", "request_item_costs", "shipment_costs", "inventory_costs", "agent_task_costs"]) {
      const rows = await t.run(team.supervisor.actor, `select * from public.${table}`);
      expect(rows, table).toHaveLength(0);
    }
    const history = await t.run<{ field: string }>(team.supervisor.actor, "select field from public.price_history where field = 'cost'");
    expect(history).toHaveLength(0);
    const leaderCosts = await t.run(team.leader.actor, "select * from public.price_costs");
    expect(leaderCosts).toHaveLength(1);
    const leaderHistory = await t.run(team.leader.actor, "select * from public.price_history where field = 'cost'");
    expect(leaderHistory.length).toBeGreaterThan(0);
    // ولا في Realtime: جدول الطلبات المنشور بلا أعمدة تكلفة
    const cols = await t.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'requests' and column_name ~ 'cost'",
    );
    expect(cols).toHaveLength(0);
    const published = await t.query<{ tablename: string }>("select tablename from pg_publication_tables where pubname = 'supabase_realtime'");
    expect(published.map((p) => p.tablename)).toEqual(["requests"]);
  });
});

describe("السجل وExcel", () => {
  it("كل تغيير يُسجَّل بالقديم والجديد والفاعل", async () => {
    await setGeneralPrice(t, team.leader.actor, "part", "coil", "first", 9000);
    await setGeneralPrice(t, team.leader.actor, "part", "coil", "first", 9500);
    const rows = await t.query<{ old_value: number | null; new_value: number; actor: string; source: string }>(
      "select old_value, new_value, actor, source from public.price_history where item_ref = 'coil' and grade = 'first' and field = 'price' order by id",
    );
    expect(rows).toEqual([
      { old_value: null, new_value: 9000, actor: team.leader.id, source: "manual" },
      { old_value: 9000, new_value: 9500, actor: team.leader.id, source: "manual" },
    ]);
  });

  it("استيراد 10 صفوف دفعة واحدة في السجل، وصف خاطئ يلغي الدفعة كلها", async () => {
    const keys = ["battery", "starter", "coil", "spark_plugs", "sensors", "maf", "throttle_body", "fuses_relays", "bulbs", "headlamp"];
    const rows = keys.map((k, i) => ({ item_type: "part", item_ref: k, grade: "agency", generation_id: null, price: 10000 + i * 100, available: true }));
    const result = await t.run<{ r: { rows: number; changes: number; batch_id: string } }>(team.leader.actor, "select public.apply_price_batch($1::jsonb) as r", [
      JSON.stringify(rows),
    ]);
    expect(result[0].r.rows).toBe(10);
    const logged = await t.query<{ n: number }>("select count(*)::int as n from public.price_history where batch_id = $1 and source = 'excel'", [
      result[0].r.batch_id,
    ]);
    expect(logged[0].n).toBe(result[0].r.changes);
    expect(result[0].r.changes).toBeGreaterThanOrEqual(10);

    const bad = [...rows.map((r) => ({ ...r, price: r.price + 1 })), { item_type: "part", item_ref: "no_such_part", grade: "agency", generation_id: null, price: 5 }];
    const err = await errorOf(t.run(team.leader.actor, "select public.apply_price_batch($1::jsonb)", [JSON.stringify(bad)]));
    expect(err.message).toBe("unknown_item");
    const unchanged = await t.query<{ price: number }>("select price from public.prices where item_ref = 'battery' and grade = 'agency' and generation_id is null");
    expect(unchanged[0].price).toBe(10000);
  });
});
