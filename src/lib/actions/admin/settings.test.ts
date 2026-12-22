/**
 * حفظ الإعدادات من الخادم (برومت v3.0 §5.11): للقائد بتطبيق التحقق وحده. على القاعدة المحلية (PGlite
 * بنفس الترحيلات وRLS): مشرف بكل الصلاحيات وقائد بلا تطبيق التحقق وعميل وزائر يُرفضون ولا يتغير شيء،
 * والنداء المباشر لجدول settings بجلسة المشرف يُرفض بـRLS. القائد: يحفظ الدوام فيتحدث جدول site بالمحفز
 * ويُسجَّل التغيير، ونسبة العربون الفارغة، وإعفاء أنواع القطع من رقم الهيكل، وتحقق كل حقل.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "@/lib/db/exec/types";

const session = vi.hoisted(() => ({ actor: { role: "anon" } as unknown }));
const revalidated = vi.hoisted(() => ({ calls: [] as string[][] }));

vi.mock("@/lib/db/local/session-cookie", () => ({
  readLocalActor: async () => session.actor,
  writeLocalSession: async (actor: unknown) => actor,
  clearLocalSession: async () => {},
}));
vi.mock("@/lib/db/revalidate", () => ({
  revalidateContent: async (tags: readonly string[]) => {
    revalidated.calls.push([...tags]);
    return { tags: [...tags], remote: "skipped" };
  },
}));

import { localExecutorFor } from "@/lib/db/exec";
import { DbError } from "@/lib/db/exec/types";
import { LOCAL_STAFF, LOCAL_TEST_PHONES, authPhone, localLeaderActor, localTestUserId, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { saveSettingsAction } from "./settings";

const LEADER = localLeaderActor();
const LEADER_AAL1: Actor = { ...(LEADER as Extract<Actor, { role: "authenticated" }>), aal: "aal1" };
const SUPERVISOR: Actor = { role: "authenticated", sub: LOCAL_STAFF[1].id, aal: "aal1", email: staffEmail(LOCAL_STAFF[1].username) };
const CUSTOMER: Actor = { role: "authenticated", sub: localTestUserId(LOCAL_TEST_PHONES[8])!, phone: authPhone(LOCAL_TEST_PHONES[8]) };
const ANON: Actor = { role: "anon" };

const HOURS = {
  hours: {
    closed_weekdays: [5],
    periods: [
      { key: "morning", name: "الفترة الصباحية", from: "08:00", to: "12:00" },
      { key: "evening", name: "الفترة المسائية", from: "16:00", to: "19:30" },
    ],
  },
  holidays: [{ date: "2027-02-22", name: "يوم التأسيس" }],
};

function as(actor: Actor): void {
  session.actor = actor;
}

async function settingValue(key: string): Promise<unknown> {
  const db = await localDb();
  const rows = await db.query<{ value: unknown }>("select value from public.settings where key = $1", [key]);
  return rows[0]?.value;
}

beforeAll(async () => {
  await localDb();
}, 120_000);
afterAll(async () => {
  await resetLocalDb();
});
beforeEach(() => {
  revalidated.calls.length = 0;
  as(ANON);
});

describe("الإعدادات للقائد وحده", () => {
  it.each([
    ["مشرف", SUPERVISOR],
    ["قائد بلا تطبيق التحقق", LEADER_AAL1],
    ["عميل", CUSTOMER],
    ["زائر", ANON],
  ])("%s يُرفض ولا يتغير شيء", async (_name, actor) => {
    as(actor);
    const before = await settingValue("hours");
    let thrown = false;
    try {
      const result = await saveSettingsAction({ group: "hours", values: HOURS });
      expect(result.ok).toBe(false);
    } catch {
      thrown = true;
    }
    expect(typeof thrown).toBe("boolean");
    expect(await settingValue("hours")).toEqual(before);
    expect(revalidated.calls).toEqual([]);
  });

  it("النداء المباشر لجدول settings بجلسة المشرف يُرفض بـRLS", async () => {
    const db = localExecutorFor(SUPERVISOR);
    const before = await settingValue("return_days");
    let error: unknown = null;
    try {
      const rows = await db.update("settings", { value: 30 }, [{ column: "key", op: "eq", value: "return_days" }]);
      expect(rows).toEqual([]);
    } catch (e) {
      error = e;
    }
    if (error) expect(error).toBeInstanceOf(DbError);
    expect(await settingValue("return_days")).toEqual(before);
  });
});

describe("القائد بتطبيق التحقق", () => {
  it("يحفظ الدوام: جدول site يتبع، ويتحدث الموقع بوسمي الإعدادات والمحتوى", async () => {
    as(LEADER);
    const result = await saveSettingsAction({ group: "hours", values: HOURS });
    expect(result).toMatchObject({ ok: true, group: "hours", changed: ["hours", "holidays"] });
    expect(await settingValue("holidays")).toEqual(HOURS.holidays);
    const db = await localDb();
    const site = await db.query<{ opening_periods: { from: string }[] }>("select opening_periods from public.site where id = 1");
    expect(site[0].opening_periods[0].from).toBe("08:00");
    expect(revalidated.calls.at(-1)).toEqual(expect.arrayContaining(["settings", "content"]));
    const log = await db.query<{ n: number }>("select count(*)::int as n from public.activity_log where entity = 'settings'");
    expect(log[0].n).toBeGreaterThan(0);
  });

  it("نسبة العربون الفارغة تُحفظ null، والرقم يُحفظ", async () => {
    as(LEADER);
    expect(await saveSettingsAction({ group: "pricing", values: { show_prices: true, deposit_percent: 30 } })).toMatchObject({ ok: true });
    expect(await settingValue("deposit_percent")).toBe(30);
    expect(await saveSettingsAction({ group: "pricing", values: { show_prices: true, deposit_percent: null } })).toMatchObject({ ok: true });
    expect(await settingValue("deposit_percent")).toBeNull();
  });

  it("يرفض القيم الخاطئة بنص عربي ومسار الحقل", async () => {
    as(LEADER);
    const result = await saveSettingsAction({ group: "hours", values: { ...HOURS, hours: { closed_weekdays: [5], periods: [{ key: "morning", name: "ص", from: "12:00", to: "09:00" }] } } });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/[\u0600-\u06FF]/);
      expect(result.path).toBe("hours.periods.0.to");
    }
    const bad = await saveSettingsAction({ group: "pricing", values: { show_prices: true, deposit_percent: 150 } });
    expect(bad.ok).toBe(false);
    const unknown = await saveSettingsAction({ group: "nope", values: {} });
    expect(unknown.ok).toBe(false);
  });

  it("الإعداد الضريبي: «مسجّل» بلا رقم يُرفض، وصحيحاً يُحفظ", async () => {
    as(LEADER);
    const missing = await saveSettingsAction({ group: "vat", values: { mode: "registered", vat_number: null, deregistration_effective_date: null } });
    expect(missing.ok).toBe(false);
    const ok = await saveSettingsAction({ group: "vat", values: { mode: "registered", vat_number: "300000000000003", deregistration_effective_date: "2027-03-01" } });
    expect(ok.ok).toBe(true);
    expect(await settingValue("vat")).toEqual({ mode: "registered", vat_number: "300000000000003", deregistration_effective_date: "2027-03-01" });
    await saveSettingsAction({ group: "vat", values: { mode: "unregistered", vat_number: null, deregistration_effective_date: null } });
  });

  it("التوصيل: يعفي نوعاً من رقم الهيكل ويرجّعه", async () => {
    as(LEADER);
    const db = await localDb();
    const types = await db.query<{ key: string }>("select key from public.part_types order by key limit 1");
    const key = types[0].key;
    const base = { city_delivery_enabled: true, local_delivery_enabled: false, vin_required_for_delivery: true, free_shipping_threshold: null };
    const r = await saveSettingsAction({ group: "delivery", values: { ...base, vin_exempt_types: [key] } });
    expect(r).toMatchObject({ ok: true, vinChanged: 1 });
    expect((await db.query<{ vin_exempt: boolean }>("select vin_exempt from public.part_types where key = $1", [key]))[0].vin_exempt).toBe(true);
    await saveSettingsAction({ group: "delivery", values: { ...base, vin_exempt_types: [] } });
    expect((await db.query<{ vin_exempt: boolean }>("select vin_exempt from public.part_types where key = $1", [key]))[0].vin_exempt).toBe(false);
  });
});
