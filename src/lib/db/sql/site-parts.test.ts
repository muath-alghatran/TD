/**
 * توفر مخزون حائل للعميل (20261216121200_site_parts.sql): متوفر أو لا فقط، بلا كميات، ويقرؤه الزائر.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { errorOf } from "./fixtures";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.close();
});

describe("part_hail_stock (20261216121200_site_parts.sql)", () => {
  it("متوفر أو لا فقط للقطع التي لها صف مخزون، بلا كميات، ويقرؤها الزائر", async () => {
    await t.query(
      `insert into public.inventory (sku, part_key, grade, name, qty_hail, qty_reserved, available) values
         ('PHS-1', 'alternator', 'agency', 'دينمو', 2, 0, true),
         ('PHS-2', 'starter', 'agency', 'سلف', 1, 1, true)
       on conflict do nothing`,
    );
    const keys = JSON.stringify([
      { part: "alternator", grade: "agency" },
      { part: "starter", grade: "agency" },
      { part: "headlamp", grade: "agency" },
    ]);
    const rows = await t.run<{ stock: Record<string, boolean> }>({ role: "anon" }, "select public.part_hail_stock($1::jsonb) as stock", [keys]);
    expect(rows[0].stock).toEqual({ "alternator|agency": true, "starter|agency": false });
    const bad = await errorOf(t.run({ role: "anon" }, "select public.part_hail_stock('{}'::jsonb)"));
    expect(bad.message).toBe("invalid_entry");
  });
});
