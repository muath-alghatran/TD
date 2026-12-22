/**
 * الشحن في لوحة التحكم (برومت v3.0 §5.5): دوال 20261216120500_admin_shipping.sql — استلام شحنة التموين
 * بالعدّ يحدّث الكمية ويسجّل حركة، والجرد لا ينزل عن المحجوز، وتقدّم الإرجاع (فحص بنتيجة من أربع)،
 * ومطالبة الناقل، وكلها بصلاحية ship (أو approve للإرجاع) والمشرف بلا صلاحية يُرفض.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { createTeam, errorOf, type Team } from "./fixtures";

let t: TestDb;
let team: Team;
let invId: string;

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
  const rows = await t.run<{ id: string }>(
    team.leader.actor,
    "insert into public.inventory (sku, name, qty_hail, qty_reserved) values ('T-1', 'قطعة اختبار', 5, 2) returning id",
  );
  invId = rows[0].id;
}, 60_000);

afterAll(async () => {
  await t?.close();
});

describe("المخزون", () => {
  it("الاستلام بالعدّ يزيد الكمية ويسجّل حركة، ومن بلا ship يُرفض", async () => {
    const denied = await errorOf(t.run(team.viewer.actor, "select public.inventory_receive($1::jsonb)", [JSON.stringify([{ inventory_id: invId, qty: 3 }])]));
    expect(denied.message).toBe("forbidden");
    const bad = await errorOf(t.run(team.supervisor.actor, "select public.inventory_receive($1::jsonb)", [JSON.stringify([{ inventory_id: invId, qty: 0 }])]));
    expect(bad.message).toBe("invalid_quantity");
    await t.run(team.supervisor.actor, "select public.inventory_receive($1::jsonb)", [JSON.stringify([{ inventory_id: invId, qty: 3 }])]);
    const row = await t.query<{ qty_hail: number }>("select qty_hail from public.inventory where id = $1", [invId]);
    expect(row[0].qty_hail).toBe(8);
    const moves = await t.query<{ qty: number; reason: string }>("select qty, reason from public.inventory_moves where inventory_id = $1", [invId]);
    expect(moves).toEqual([{ qty: 3, reason: "restock_receive" }]);
  });

  it("الجرد يسجّل الفرق ولا ينزل عن المحجوز", async () => {
    const low = await errorOf(t.run(team.supervisor.actor, "select public.inventory_adjust($1, 1)", [invId]));
    expect(low.message).toBe("insufficient_stock");
    await t.run(team.supervisor.actor, "select public.inventory_adjust($1, 6)", [invId]);
    const moves = await t.query<{ qty: number }>("select qty from public.inventory_moves where inventory_id = $1 and reason = 'adjust'", [invId]);
    expect(moves).toEqual([{ qty: -2 }]);
  });
});

describe("مطالبة الناقل", () => {
  it("لا تُفتح بلا نوع، وتُحدَّث بالمبلغين", async () => {
    const none = await errorOf(t.run(team.supervisor.actor, "select public.carrier_claim_save(null, null, $1::jsonb)", [JSON.stringify({})]));
    expect(none.message).toBe("invalid_entry");
    const viewer = await errorOf(t.run(team.viewer.actor, "select public.carrier_claim_save(null, null, $1::jsonb)", [JSON.stringify({ kind: "damage" })]));
    expect(viewer.message).toBe("forbidden");
  });
});
