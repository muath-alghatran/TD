/**
 * الرجوع للبذرة: في Supabase أي خطأ (قاعدة غير مرحّلة) يعطي البذرة بتحذير واحد، ووقت البناء بلا Supabase
 * تُقرأ البذرة مباشرة بلا قاعدة، وفي المحلي الخطأ يُرمى. المنفّذ مقلّد هنا.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DbError } from "../exec/types";

const select = vi.fn();
const rpc = vi.fn();

vi.mock("@/lib/db/exec", () => ({
  publicExecutor: vi.fn(() => ({ driver: "supabase", actor: { role: "anon" }, select, rpc })),
  sessionExecutor: vi.fn(async () => ({ driver: "supabase", actor: { role: "anon" }, select, rpc })),
}));

const SUPABASE_ENV = { NEXT_PUBLIC_SUPABASE_URL: "https://td-test.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" };

beforeEach(() => {
  vi.resetModules();
  select.mockReset();
  rpc.mockReset();
  // CI يبني بـLOCAL_DB_AT_BUILD=1 (القرار 324) في الخطوة نفسها التي تشغّل الاختبارات: يُعزل هنا
  vi.stubEnv("LOCAL_DB_AT_BUILD", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function stubEnv(values: Record<string, string>) {
  for (const [k, v] of Object.entries(values)) vi.stubEnv(k, v);
}

describe("الرجوع للبذرة", () => {
  it("Supabase بقاعدة غير مرحّلة: البذرة بتحذير واحد لكل جدول، والصفحة لا تفشل", async () => {
    stubEnv(SUPABASE_ENV);
    select.mockRejectedValue(new DbError('relation "public.faq" does not exist', "42P01"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { readTable } = await import("./index");
    const rows = await readTable("faq", { columns: ["id"], filters: [{ column: "scopes", op: "contains", value: ["keys"] }], order: [{ column: "sort" }] });
    expect(rows.map((r) => r.id)).toEqual(["keys-types", "keys-after"]);
    await readTable("faq");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain("faq");
  });

  it("القراءات فوقها ترجع للبذرة أيضاً: الكتالوج والإعدادات والأسعار ووثيقة المثال", async () => {
    stubEnv(SUPABASE_ENV);
    select.mockRejectedValue(new TypeError("fetch failed"));
    rpc.mockRejectedValue(new TypeError("fetch failed"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const data = await import("@/lib/data");
    expect((await data.getPartsCatalog()).types).toHaveLength(83);
    expect((await data.getPublicSettings()).show_prices).toBe(true);
    expect((await data.listPartOffers()).every((o) => o.price === null)).toBe(true);
    expect((await data.getMaintenanceDocument("sample"))?.number).toBe("TD-K-SAMPLE");
    expect((await data.getSite()).unified_number).toBe("7050743280");
  });

  it("وقت البناء بلا Supabase: البذرة مباشرة، ولا نداء لأي منفّذ", async () => {
    stubEnv({ NEXT_PHASE: "phase-production-build", DB_DRIVER: "local" });
    const { readTable, contentSource } = await import("./index");
    expect(contentSource()).toBe("seed");
    expect(await readTable("grades", { columns: ["key"], order: [{ column: "sort" }] })).toEqual([{ key: "agency" }, { key: "first" }]);
    const data = await import("@/lib/data");
    expect(await data.listEnabledVehicles()).toHaveLength(20);
    expect(select).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("وقت البناء مع Supabase يقرأ القاعدة", async () => {
    stubEnv({ ...SUPABASE_ENV, NEXT_PHASE: "phase-production-build" });
    select.mockResolvedValue([{ key: "agency" }]);
    const { readTable, contentSource } = await import("./index");
    expect(contentSource()).toBe("db");
    expect(await readTable("grades", { columns: ["key"] })).toEqual([{ key: "agency" }]);
  });

  it("المحلي لا يخفي الخطأ", async () => {
    stubEnv({ DB_DRIVER: "local" });
    select.mockRejectedValue(new DbError("boom", "XX000"));
    const { readTable } = await import("./index");
    await expect(readTable("faq")).rejects.toMatchObject({ dbMessage: "boom" });
  });

  it("جدول الموظفين لمن لا يراه (زائر بلا صلاحية): قوالب البذرة", async () => {
    stubEnv({ DB_DRIVER: "local" });
    select.mockRejectedValue(new DbError("permission denied for table message_templates", "42501"));
    const { readStaffTable } = await import("./index");
    expect((await readStaffTable("message_templates", { columns: ["key"] })).length).toBeGreaterThan(0);
  });
});
