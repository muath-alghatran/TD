/**
 * الأسعار العامة على القاعدة المحلية ببيانات الاختبار: السعر العام لدينمو وكالة، وتخصيصه لجيل لاندكروزر
 * J200، وجودة بلا سعر ← null، و«إظهار الأسعار» مطفأ ← لا صفوف. ودوال القراءة فوقها في src/lib/data.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createLocalExecutor } from "../exec/local";
import { eq } from "../exec/types";
import { localLeaderActor } from "../local/fixtures";
import { localDb } from "../local/instance";
import { pricesFor, resolvePublicPrice } from "./index";

const J200 = "toyota-land-cruiser-j200";
const J300 = "toyota-land-cruiser-j300";
const key = (grade: string | null, generation_id: string | null) => ({ item_type: "part", item_ref: "alternator", grade, generation_id });

beforeAll(async () => {
  await localDb();
}, 120_000);

describe("pricesFor", () => {
  it("كل صفوف القطعة: العام وتخصيص الجيل، بلا تكلفة ولا معرّف", async () => {
    const rows = await pricesFor({ item_type: "part", item_refs: ["alternator"] });
    expect(rows).toContainEqual({ item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null, price: 85000, warranty_months: 6, available: true });
    expect(rows).toContainEqual(expect.objectContaining({ grade: "agency", generation_id: J200, price: 120000 }));
    expect(rows.every((r) => !("id" in r) && !("cost" in r))).toBe(true);
  });

  it("الاختيار بسيارة العميل: تخصيص الجيل، وإلا العام، وإلا null", async () => {
    const rows = await pricesFor({ item_type: "part", item_refs: ["alternator"] });
    expect(resolvePublicPrice(rows, key("agency", J200))).toEqual({ price: 120000, warranty_months: null, available: true, scope: "generation" });
    expect(resolvePublicPrice(rows, key("agency", J300))).toEqual({ price: 85000, warranty_months: 6, available: true, scope: "general" });
    expect(resolvePublicPrice(rows, key("agency", null))).toMatchObject({ price: 85000, scope: "general" });
    expect(resolvePublicPrice(rows, key("first", J200))).toEqual({ price: null, warranty_months: null, available: null, scope: null });
    // الضمان من جدول الضمان حين لا مدة في صف السعر
    const withRules = resolvePublicPrice(rows, key("agency", J200), {
      context: { category_key: "electrical", grade: "agency" },
      rules: [{ category_key: "electrical", grade_key: "agency", months: 3 }],
    });
    expect(withRules.warranty_months).toBe(3);
  });

  it("generation_ids: [] للعام وحده، وقائمة للعام مع أجيالها فقط", async () => {
    const general = await pricesFor({ item_type: "part", item_refs: ["alternator"], generation_ids: [] });
    expect(general.every((r) => r.generation_id === null)).toBe(true);
    const j300 = await pricesFor({ item_type: "part", item_refs: ["alternator"], generation_ids: [J300] });
    expect(j300.every((r) => r.generation_id === null)).toBe(true);
    const j200 = await pricesFor({ item_type: "part", item_refs: ["alternator"], generation_ids: [J200] });
    expect(j200.some((r) => r.generation_id === J200)).toBe(true);
    expect(await pricesFor({ item_type: "part", item_refs: [] })).toEqual([]);
  });

  it("شغل اليد وطقم المفاتيح وعرض التصفية من جدول الأسعار نفسه", async () => {
    expect(await pricesFor({ item_type: "labor", item_refs: ["alignment"] })).toEqual([
      expect.objectContaining({ item_ref: "alignment", grade: null, price: 15000 }),
    ]);
    expect(await pricesFor({ item_type: "key_set", item_refs: [`${J200}-smart`] })).toEqual([expect.objectContaining({ price: 95000, warranty_months: 12 })]);
    expect(await pricesFor({ item_type: "tasfiya", item_refs: ["landcruiser-2008-2015"] })).toEqual([expect.objectContaining({ grade: "agency", price: 180000 })]);
  });

  it("«إظهار الأسعار» مطفأ: لا صفوف (كما تفعل RLS للزائر)", async () => {
    const leader = createLocalExecutor(localLeaderActor(), { db: localDb });
    await leader.update("settings", { value: false }, [eq("key", "show_prices")]);
    try {
      expect(await pricesFor({ item_type: "part", item_refs: ["alternator"] })).toEqual([]);
      const data = await import("@/lib/data");
      expect((await data.listPartOffers()).find((o) => o.part_key === "alternator" && o.grade === "agency")?.price).toBeNull();
    } finally {
      await leader.update("settings", { value: true }, [eq("key", "show_prices")]);
    }
    expect(await pricesFor({ item_type: "part", item_refs: ["alternator"] })).not.toEqual([]);
  });
});

describe("دوال القراءة بالأسعار", () => {
  it("عروض القطع والأطقم والتصفية تحمل سعر القائد العام، وما لا سعر له null", async () => {
    const data = await import("@/lib/data");
    const offers = await data.listPartOffers();
    expect(data.offerFor(offers, "alternator", "agency")).toMatchObject({ price: 85000, warranty_months: 6, available: true });
    expect(data.offerFor(offers, "alternator", "first")).toMatchObject({ price: null, available: true });
    const sets = await data.listKeySets();
    expect(sets.find((k) => k.id === `${J200}-smart`)).toMatchObject({ price: 95000, warranty_months: 12 });
    expect(sets.find((k) => k.id === `${J200}-remote`)).toMatchObject({ price: null });
    const tasfiya = await data.getTasfiyaOffer("landcruiser-2008-2015");
    expect(tasfiya?.prices).toEqual({ agency: 180000, first: null });
    expect(tasfiya?.model_ar).toBe("لاندكروزر");
    expect((await data.listPrices({ item_type: "part", item_refs: ["headlamp"], generation_ids: [] })).find((r) => r.grade === "agency")?.price).toBe(45000);
  });
});
