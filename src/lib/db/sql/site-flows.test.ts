/**
 * حمولة المواعيد العامة (20261216121100_site_flows.sql): أعداد فقط، تُقرأ بلا دخول، وتستثني الملغاة.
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

describe("public_slot_load", () => {
  it("تُرجع مصفوفة فارغة بلا حجوزات، ولا تقبل مدى أكبر من 62 يوماً", async () => {
    const rows = await t.run<{ load: unknown[] }>({ role: "anon" }, "select public.public_slot_load('2027-01-01', '2027-01-31') as load");
    expect(rows[0].load).toEqual([]);
    const bad = await errorOf(t.run({ role: "anon" }, "select public.public_slot_load('2027-01-01', '2027-06-01')"));
    expect(bad.message).toBe("invalid_range");
  });
});
