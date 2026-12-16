/**
 * دوال القراءة الجديدة (الإعدادات العامة والشحن والسياسات والأسعار) على القاعدة المحلية ببيانات الاختبار،
 * ووسومها من القائمة.
 */
import { beforeAll, describe, expect, it } from "vitest";
import {
  PUBLIC_SETTING_DEFAULTS,
  READERS,
  TAGS,
  getPolicy,
  getPublicSettings,
  getShippingTables,
  listCities,
  listMessageTemplates,
  listPolicies,
} from "./index";
import { localDb } from "@/lib/db/local/instance";

beforeAll(async () => {
  await localDb();
}, 120_000);

describe("دوال القراءة الجديدة", () => {
  it("الإعدادات العامة: قيم القاعدة فوق القيم الأولى، وبلا الإعدادات الداخلية", async () => {
    const settings = await getPublicSettings();
    expect(settings.show_prices).toBe(true);
    expect(settings.hours.closed_weekdays).toEqual([5]);
    expect(settings.vat).toEqual({ mode: "unregistered", vat_number: null, deregistration_effective_date: null });
    expect(settings.trial_mode).toBe(true);
    expect(Object.keys(settings).sort()).toEqual(Object.keys(PUBLIC_SETTING_DEFAULTS).sort());
    expect("margin_alert_percent" in settings).toBe(false);
    expect("deposit_percent" in settings).toBe(false);
  });

  it("المدن: المفعّلة فقط افتراضياً، وكلها بالطلب، والجداول برسوم الاختبار", async () => {
    expect((await listCities()).map((c) => c.id).sort()).toEqual(["jazan", "rafha", "riyadh"]);
    const all = await listCities({ all: true });
    expect(all.length).toBeGreaterThanOrEqual(12);
    expect(all.every((c) => !("trust_factor" in c))).toBe(true);
    const tables = await getShippingTables();
    expect(tables.origins.map((o) => o.id)).toEqual(["hail", "riyadh"]);
    expect(tables.zones.map((z) => z.id)).toEqual(["test-north", "test-central", "test-south"]);
    expect(tables.rates.find((r) => r.fee_zone_id === "test-south" && r.lane === "parcel" && r.max_weight_kg === 20)?.fee).toBe(6000);
    expect(tables.lanes).toContainEqual({ city_id: "jazan", origin_id: "hail", ship_days_min: 3, ship_days_max: 5 });
  });

  it("السياسات بحالة «مسودة» وبلا نص حتى يكتبها المالك", async () => {
    const policies = await listPolicies();
    expect(policies.map((p) => p.slug)).toEqual(["privacy", "returns", "shipping", "warranty"]);
    expect(policies.every((p) => p.status === "draft" && p.body === null && p.version === 1)).toBe(true);
    expect((await getPolicy("shipping"))?.title).toBe("سياسة الشحن");
    expect(await getPolicy("nope")).toBeNull();
  });

  it("قوالب الرسائل للزائر (اللوحة التجريبية بلا دخول): قوالب البذرة", async () => {
    expect((await listMessageTemplates()).map((t) => t.key)).toContain("approved_online");
  });

  it("كل دالة قراءة بوسم من القائمة، والجديدة مسجّلة", () => {
    const allowed = new Set<string>(Object.values(TAGS));
    for (const r of READERS) expect(r.tags.every((t) => allowed.has(t)), r.name).toBe(true);
    const names = READERS.map((r) => r.name);
    for (const name of ["getPublicSettings", "listCities", "getShippingTables", "listPolicies", "getPolicy", "listPrices"]) expect(names).toContain(name);
  });
});
