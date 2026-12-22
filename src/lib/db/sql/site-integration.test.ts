/**
 * إعداد promise العام (20261216121400_site_integration.sql): يقرؤه الزائر، ويطابق نموذج محرك الوعد،
 * ولا يكتبه إلا القائد.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_PROMISE_SETTINGS } from "@/lib/default-promise-settings";
import { createTestDb, type TestDb } from "./harness";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.close();
});

describe("setting promise", () => {
  it("يقرؤه الزائر بلا دخول ويطابق DEFAULT_PROMISE_SETTINGS", async () => {
    const rows = await t.run<{ v: unknown }>({ role: "anon" }, "select public.public_setting('promise') as v");
    expect(rows[0].v).toEqual(DEFAULT_PROMISE_SETTINGS);
  });

  it("الدالة لا تنفَّذ بلا صلاحية صريحة لغير الأدوار الثلاثة", async () => {
    const rows = await t.query<{ anon: boolean; pub: boolean }>(
      "select has_function_privilege('anon', 'public.public_setting(text)', 'execute') as anon, has_function_privilege('public', 'public.public_setting(text)', 'execute') as pub",
    );
    expect(rows[0].anon).toBe(true);
    expect(rows[0].pub).toBe(false);
  });
});
