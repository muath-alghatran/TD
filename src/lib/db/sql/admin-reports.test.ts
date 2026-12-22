/**
 * الإعدادات في لوحة التحكم (برومت v3.0 §5.11): دالة settings_save من 20261216121000_admin_reports.sql.
 * للقائد بتطبيق التحقق وحده، ودفعة واحدة كلها أو لا شيء، وتحفظ JSON null، وترفض المفتاح المجهول، ويُسجَّل
 * كل تغيير بقيمته قبل وبعد، ويتبعها جدول site. والمشرف لا يكتب جدول settings مباشرة (RLS).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { createTeam, errorOf, newCustomer, type Team } from "./fixtures";

let t: TestDb;
let team: Team;

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

async function value(key: string): Promise<unknown> {
  return (await t.query<{ value: unknown }>("select value from public.settings where key = $1", [key]))[0]?.value;
}

describe("settings_save", () => {
  it("القائد يكتب مجموعة دفعة واحدة، ويحفظ JSON null، ويُسجَّل قبل وبعد", async () => {
    const out = await t.run<{ r: string[] }>(team.leader.actor, "select public.settings_save($1::jsonb) as r", [JSON.stringify({ deposit_percent: 30, free_shipping_threshold: 50000 })]);
    expect(out[0].r.sort()).toEqual(["deposit_percent", "free_shipping_threshold"]);
    expect(await value("deposit_percent")).toBe(30);
    await t.run(team.leader.actor, "select public.settings_save($1::jsonb)", [JSON.stringify({ deposit_percent: null })]);
    expect(await value("deposit_percent")).toBeNull();
    const row = (await t.query<{ present: boolean }>("select (value is not null) as present from public.settings where key = 'deposit_percent'"))[0];
    expect(row.present).toBe(true);
    const log = await t.query<{ before: { value: unknown }; after: { value: unknown } }>(
      "select before, after from public.activity_log where entity = 'settings' and entity_id = 'deposit_percent' order by at desc limit 1",
    );
    expect(log[0].before.value).toBe(30);
    expect(log[0].after.value).toBeNull();
  });

  it("مفتاح مجهول يُرفض ولا يُكتب شيء من الدفعة", async () => {
    const before = await value("return_days");
    const e = await errorOf(t.run(team.leader.actor, "select public.settings_save($1::jsonb)", [JSON.stringify({ return_days: 21, nope_key: 1 })]));
    expect(e.message).toContain("unknown_setting");
    expect(await value("return_days")).toEqual(before);
  });

  it("قيمة غير كائن أو فارغة تُرفض", async () => {
    for (const bad of ["[]", "{}", "5"]) {
      const e = await errorOf(t.run(team.leader.actor, "select public.settings_save($1::jsonb)", [bad]));
      expect(e.message).toContain("invalid_values");
    }
  });

  it("المشرف بكل الصلاحيات والقائد بلا تطبيق التحقق والعميل والزائر يُرفضون", async () => {
    const customer = await newCustomer(t);
    for (const actor of [team.supervisor.actor, team.leader.actorAal1, team.viewer.actor, customer.actor, { role: "anon" as const }]) {
      const e = await errorOf(t.run(actor, "select public.settings_save($1::jsonb)", [JSON.stringify({ return_days: 99 })]));
      expect(e.message).toMatch(/leader_only|permission denied/);
    }
    expect(await value("return_days")).not.toBe(99);
  });

  it("الكتابة المباشرة لجدول settings بجلسة المشرف لا تغيّر شيئاً", async () => {
    const rows = await t.run(team.supervisor.actor, "update public.settings set value = '5'::jsonb where key = 'return_days' returning key");
    expect(rows).toHaveLength(0);
  });

  it("تغيير الدوام والمركز يتبعه جدول site بالمحفز", async () => {
    await t.run(team.leader.actor, "select public.settings_save($1::jsonb)", [
      JSON.stringify({ hours: { closed_weekdays: [4, 5], periods: [{ key: "morning", name: "ص", from: "08:00", to: "13:00" }] } }),
    ]);
    const site = (await t.query<{ closed_weekdays: number[]; opening_periods: { from: string }[] }>("select closed_weekdays, opening_periods from public.site where id = 1"))[0];
    expect(site.closed_weekdays).toEqual([4, 5]);
    expect(site.opening_periods[0].from).toBe("08:00");
  });
});
