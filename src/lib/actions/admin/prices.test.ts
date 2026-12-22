/**
 * قفل السعر من الخادم (برومت v3.0 §8: «محاولة تعديل سعر من حساب مشرف تُرفض من الخادم وRLS، لا من الواجهة
 * فقط»): Server Actions شاشات الأسعار على القاعدة المحلية (PGlite بنفس الترحيلات وبيانات الاختبار) بجلسة
 * مشرف بكل الصلاحيات القابلة للمنح، وقائد بلا تطبيق التحقق، وعميل، وزائر — كلها تُرفض قبل القاعدة ولا يتغير
 * شيء. والنداء المباشر لدوال القاعدة وجداولها بجلسة المشرف يُرفض أيضاً. ثم القائد بتطبيق التحقق تنجح
 * كتاباته ويتحدث الموقع بوسم الأسعار.
 * كوكي الجلسة المحلية لا يُقرأ خارج طلب، فيُستبدل بمنفّذ يختاره الاختبار.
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

import { DB_ERROR_TEXT } from "@/lib/db/errors";
import { localExecutorFor } from "@/lib/db/exec";
import { DbError, eq, isNull } from "@/lib/db/exec/types";
import { LOCAL_STAFF, LOCAL_TEST_PHONES, authPhone, localLeaderActor, localTestUserId, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { PRICE_MESSAGES } from "@/lib/validation/admin/prices";
import {
  priceRequestsVersion,
  resolvePriceRequestAction,
  setCostAction,
  setModelPriceAction,
  setPriceAction,
  setTowBandsAction,
  setWarrantyAction,
} from "./prices";

const LEADER = localLeaderActor();
const LEADER_AAL1: Actor = { ...(LEADER as Extract<Actor, { role: "authenticated" }>), aal: "aal1" };
const SUPERVISOR: Actor = { role: "authenticated", sub: LOCAL_STAFF[1].id, aal: "aal1", email: staffEmail(LOCAL_STAFF[1].username) };
const CUSTOMER: Actor = { role: "authenticated", sub: localTestUserId(LOCAL_TEST_PHONES[8])!, phone: authPhone(LOCAL_TEST_PHONES[8]) };
const ANON: Actor = { role: "anon" };

const J200 = "toyota-land-cruiser-j200";
const J300 = "toyota-land-cruiser-j300";
const BAND = { key: "in_hail:0-10", label: "داخل حائل حتى 10 كم", scope: "inside" as const, km_from: 0, km_to: 10 };

function as(actor: Actor): void {
  session.actor = actor;
}

/** صف السعر كما في القاعدة (بصلاحية المالك) */
async function priceRow(itemType: string, itemRef: string, grade: string | null, generationId: string | null) {
  const db = await localDb();
  const rows = await db.query<{ id: string; price: number | null; warranty_months: number | null; available: boolean | null }>(
    `select id, price, warranty_months, available from public.prices
     where item_type = $1 and item_ref = $2 and grade is not distinct from $3 and generation_id is not distinct from $4`,
    [itemType, itemRef, grade, generationId],
  );
  return rows[0] ?? null;
}

async function errorOf(promise: Promise<unknown>): Promise<DbError> {
  try {
    await promise;
  } catch (error) {
    return error as DbError;
  }
  throw new Error("توقعنا خطأ ولم يحدث");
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

describe("قفل السعر: غير القائد يُرفض من الخادم قبل القاعدة", () => {
  const cases: [string, Actor, string][] = [
    ["مشرف بكل الصلاحيات القابلة للمنح", SUPERVISOR, "leader_only"],
    ["القائد بكلمة المرور وحدها (بلا تطبيق التحقق)", LEADER_AAL1, "forbidden"],
    ["عميل", CUSTOMER, "not_authenticated"],
    ["زائر", ANON, "not_authenticated"],
  ];

  for (const [name, actor, code] of cases) {
    it(`${name}: كل Actions الأسعار ترجع الرفض ولا يتغير شيء`, async () => {
      as(LEADER);
      const before = await priceRow("part", "alternator", "agency", null);
      expect(before?.price).toBe(85000);
      const general = before!;

      as(actor);
      const results = await Promise.all([
        setPriceAction({ item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null, values: { price: 100 } }),
        setPriceAction({ item_type: "part", item_ref: "alternator", grade: "agency", generation_id: J200, values: { price: 100 } }),
        setModelPriceAction({ item_type: "part", item_ref: "alternator", grade: "agency", vehicle_slug: "toyota-land-cruiser", values: { price: 100 } }),
        setCostAction({ price_id: general.id, cost: 100 }),
        setTowBandsAction({ bands: [BAND] }),
        setWarrantyAction({ category_key: "electrical", grade_key: "agency", months: 24 }),
        resolvePriceRequestAction({ price_request_id: "00000000-0000-4000-8000-000000000001", price: 100, scope: "request" }),
      ]);
      for (const result of results) {
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.code).toBe(code);
          expect(result.error).toBe(DB_ERROR_TEXT[code as keyof typeof DB_ERROR_TEXT]);
        }
      }
      expect(await priceRequestsVersion()).toBe("");
      expect(revalidated.calls).toEqual([]);

      expect((await priceRow("part", "alternator", "agency", null))?.price).toBe(85000);
      expect((await priceRow("part", "alternator", "agency", J200))?.price).toBe(120000);
      expect(await priceRow("part", "alternator", "agency", J300)).toBeNull();
      const db = await localDb();
      expect(await db.query("select 1 from public.price_costs")).toHaveLength(0);
      expect((await db.query<{ value: unknown[] }>("select value from public.settings where key = 'tow_bands'"))[0].value).toEqual([]);
      expect((await db.query<{ months: number | null }>("select months from public.warranty_rules where category_key = 'electrical' and grade_key = 'agency'"))[0].months).toBeNull();
    });
  }

  it("النداء المباشر بجلسة المشرف يُرفض في القاعدة: الدوال (has_permission) والجداول (RLS والصلاحيات)", async () => {
    const db = localExecutorFor(SUPERVISOR);
    const general = (await priceRow("part", "alternator", "agency", null))!;

    const setPrice = await errorOf(db.rpc("set_price", { p_item_type: "part", p_item_ref: "alternator", p_grade: "agency", p_generation_id: null, p_values: { price: 100 } }));
    expect(setPrice).toMatchObject({ dbMessage: "forbidden", code: "42501" });
    const model = await errorOf(db.rpc("set_model_price", { p_item_type: "part", p_item_ref: "alternator", p_grade: "agency", p_vehicle_slug: "toyota-land-cruiser", p_values: { price: 100 } }));
    expect(model).toMatchObject({ dbMessage: "forbidden", code: "42501" });
    expect(await errorOf(db.rpc("set_cost", { p_price_id: general.id, p_cost: 100 }))).toMatchObject({ dbMessage: "forbidden" });
    expect(await errorOf(db.rpc("set_tow_bands", { p_bands: [BAND] }))).toMatchObject({ dbMessage: "forbidden" });
    expect(await errorOf(db.rpc("apply_price_batch", { p_rows: [{ item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null, price: 100 }] }))).toMatchObject({
      dbMessage: "forbidden",
    });

    // الجداول: لا صلاحية كتابة على prices وprice_costs، وRLS تمنع warranty_rules وتُخفي التكلفة
    expect((await errorOf(db.update("prices", { price: 100 }, [eq("id", general.id)]))).code).toBe("42501");
    expect((await errorOf(db.insert("prices", { item_type: "part", item_ref: "starter", grade: "agency", price: 100 }))).code).toBe("42501");
    expect((await errorOf(db.insert("price_costs", { price_id: general.id, cost: 100 }))).code).toBe("42501");
    expect((await errorOf(db.upsert("warranty_rules", [{ category_key: "electrical", grade_key: "agency", months: 24 }], "category_key,grade_key"))).code).toBe("42501");
    expect(await db.update("warranty_rules", { months: 24 }, [eq("category_key", "electrical"), eq("grade_key", "agency")])).toEqual([]);
    expect(await db.select("price_costs")).toEqual([]);

    expect((await priceRow("part", "alternator", "agency", null))?.price).toBe(85000);
    // والمشرف يقرأ السعر ثابتاً: العام والمخصص للجيل
    const seen = await db.select("prices", { filters: [eq("item_type", "part"), eq("item_ref", "alternator"), eq("grade", "agency")], order: [{ column: "generation_id", nullsFirst: true }] });
    expect(seen.map((p) => [p.generation_id, p.price])).toEqual([
      [null, 85000],
      [J200, 120000],
    ]);
  });
});

describe("القائد بتطبيق التحقق", () => {
  it("المدخلات الخاطئة تُرفض بنصها قبل الجلسة والقاعدة", async () => {
    as(LEADER);
    const negative = await setPriceAction({ item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null, values: { price: -1 } });
    expect(negative).toMatchObject({ ok: false, code: "invalid_entry", error: PRICE_MESSAGES.price, field: "price" });
    const fraction = await setPriceAction({ item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null, values: { price: 10.5 } });
    expect(fraction).toMatchObject({ ok: false, code: "invalid_entry", field: "price" });
    // التكلفة لا تمر من set_price: مفتاح غير معروف في القيم يُرفض
    const cost = await setPriceAction({ item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null, values: { price: 1, cost: 1 } });
    expect(cost).toMatchObject({ ok: false, code: "invalid_entry" });
    const nothing = await setPriceAction({ item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null, values: {} });
    expect(nothing).toMatchObject({ ok: false, code: "invalid_entry", error: PRICE_MESSAGES.nothing });
    const type = await setPriceAction({ item_type: "shipping", item_ref: "x", grade: null, generation_id: null, values: { price: 1 } });
    expect(type).toMatchObject({ ok: false, code: "invalid_entry" });
    const months = await setWarrantyAction({ category_key: "electrical", grade_key: "agency", months: 121 });
    expect(months).toMatchObject({ ok: false, code: "invalid_entry", error: PRICE_MESSAGES.warranty });
    const overlap = await setTowBandsAction({ bands: [BAND, { ...BAND, key: "in_hail:5-20", km_from: 5, km_to: 20 }] });
    expect(overlap).toMatchObject({ ok: false, code: "invalid_entry", error: PRICE_MESSAGES.band_overlap });
    expect(revalidated.calls).toEqual([]);
    expect((await priceRow("part", "alternator", "agency", null))?.price).toBe(85000);
  });

  it("السعر العام وتخصيص الجيل: يُحفظان، ويتحدث الموقع بوسم الأسعار، والمشرف يراهما ثابتين", async () => {
    as(LEADER);
    const general = await setPriceAction({
      item_type: "part",
      item_ref: "starter",
      grade: "agency",
      generation_id: null,
      values: { price: 60000, warranty_months: 12, available: true },
    });
    expect(general).toMatchObject({ ok: true, saved: { price: 60000, warranty_months: 12, available: true } });
    const custom = await setPriceAction({ item_type: "part", item_ref: "starter", grade: "agency", generation_id: J200, values: { price: 90000 } });
    expect(custom).toMatchObject({ ok: true, saved: { price: 90000, warranty_months: null } });
    expect(revalidated.calls).toEqual([["prices"], ["prices"]]);

    // العميل (زائر) بجيل التخصيص يرى التخصيص، وبجيل آخر يرى العام
    const anon = localExecutorFor(ANON);
    expect(await anon.rpc("resolve_price", { p_item_type: "part", p_item_ref: "starter", p_grade: "agency", p_generation_id: J200 })).toMatchObject({ price: 90000, scope: "generation", warranty_months: null });
    expect(await anon.rpc("resolve_price", { p_item_type: "part", p_item_ref: "starter", p_grade: "agency", p_generation_id: J300 })).toMatchObject({ price: 60000, scope: "general", warranty_months: 12 });

    // مسح التخصيص يرجّع الجيل للسعر العام
    const cleared = await setPriceAction({ item_type: "part", item_ref: "starter", grade: "agency", generation_id: J200, values: { price: null, warranty_months: null, available: null } });
    expect(cleared).toMatchObject({ ok: true, saved: { price: null } });
    expect(await anon.rpc("resolve_price", { p_item_type: "part", p_item_ref: "starter", p_grade: "agency", p_generation_id: J200 })).toMatchObject({ price: 60000, scope: "general" });

    // مرجع غير موجود: رسالة القاعدة بنصها العربي
    const unknown = await setPriceAction({ item_type: "part", item_ref: "no_such_part", grade: "agency", generation_id: null, values: { price: 1 } });
    expect(unknown).toMatchObject({ ok: false, code: "unknown_item", error: DB_ERROR_TEXT.unknown_item });
    const noGrade = await setPriceAction({ item_type: "part", item_ref: "starter", grade: null, generation_id: null, values: { price: 1 } });
    expect(noGrade).toMatchObject({ ok: false, code: "grade_required" });
  });

  it("«طبّق على كل أجيال الموديل» يسعّر أجياله كلها", async () => {
    as(LEADER);
    const result = await setModelPriceAction({ item_type: "labor", item_ref: "alignment", grade: null, vehicle_slug: "toyota-land-cruiser", values: { price: 20000 } });
    expect(result).toEqual({ ok: true, generations: 2 });
    expect((await priceRow("labor", "alignment", null, J200))?.price).toBe(20000);
    expect((await priceRow("labor", "alignment", null, J300))?.price).toBe(20000);
    expect((await priceRow("labor", "alignment", null, null))?.price).toBe(15000);
    expect(revalidated.calls).toEqual([["prices"]]);
    const missing = await setModelPriceAction({ item_type: "labor", item_ref: "alignment", grade: null, vehicle_slug: "no-such-model", values: { price: 1 } });
    expect(missing).toMatchObject({ ok: false, code: "unknown_vehicle", error: DB_ERROR_TEXT.unknown_vehicle });
  });

  it("سعر الشراء في جدوله المستقل: القائد يكتبه ويمسحه، والمشرف لا يرى منه صفاً ولا يتحدث الموقع له", async () => {
    as(LEADER);
    const row = (await priceRow("part", "alternator", "agency", null))!;
    expect(await setCostAction({ price_id: row.id, cost: 50000 })).toEqual({ ok: true, cost: 50000 });
    expect(revalidated.calls).toEqual([]);
    expect(await localExecutorFor(LEADER).select("price_costs", { filters: [eq("price_id", row.id)] })).toMatchObject([{ cost: 50000 }]);
    expect(await localExecutorFor(SUPERVISOR).select("price_costs")).toEqual([]);
    const supervisorHistory = await localExecutorFor(SUPERVISOR).select("price_history", { filters: [eq("item_ref", "alternator")] });
    expect(supervisorHistory.length).toBeGreaterThan(0);
    expect(supervisorHistory.some((h) => h.field === "cost")).toBe(false);
    expect((await localExecutorFor(LEADER).select("price_history", { filters: [eq("item_ref", "alternator"), eq("field", "cost")] })).map((h) => h.new_value)).toEqual([50000]);

    expect(await setCostAction({ price_id: row.id, cost: null })).toEqual({ ok: true, cost: null });
    expect(await localExecutorFor(LEADER).select("price_costs", { filters: [eq("price_id", row.id)] })).toEqual([]);
    const gone = await setCostAction({ price_id: "00000000-0000-4000-8000-00000000dead", cost: 1 });
    expect(gone).toMatchObject({ ok: false, code: "not_found" });
  });

  it("شرائح السطحة وسعر الشريحة، ومدة الضمان: تُحفظ ويتحدث الموقع بوسومها", async () => {
    as(LEADER);
    const bands = await setTowBandsAction({ bands: [BAND, { key: "out_hail:0-50", label: "خارج حائل حتى 50 كم", scope: "outside", km_from: 0, km_to: 50 }] });
    expect(bands).toMatchObject({ ok: true, bands: [{ key: "in_hail:0-10" }, { key: "out_hail:0-50" }] });
    expect(revalidated.calls).toEqual([["settings", "prices"]]);
    const price = await setPriceAction({ item_type: "tow", item_ref: "in_hail:0-10", grade: null, generation_id: null, values: { price: 15000 } });
    expect(price).toMatchObject({ ok: true, saved: { price: 15000 } });
    expect(await localExecutorFor(ANON).rpc("public_setting", { p_key: "tow_bands" })).toHaveLength(2);

    revalidated.calls.length = 0;
    expect(await setWarrantyAction({ category_key: "electrical", grade_key: "agency", months: 12 })).toEqual({ ok: true, months: 12 });
    expect(revalidated.calls).toEqual([["content", "prices"]]);
    expect(await localExecutorFor(ANON).rpc("resolve_warranty", { p_part_key: "coil", p_grade: "agency" })).toBe(12);
    expect(await setWarrantyAction({ category_key: "electrical", grade_key: "agency", months: null })).toEqual({ ok: true, months: null });
    const unknown = await setWarrantyAction({ category_key: "no_such_category", grade_key: "agency", months: 6 });
    expect(unknown).toMatchObject({ ok: false });
  });

  it("طلب تسعير: «لهذه السيارة» يسعّر البند ويُحفظ للعميل التالي بنفس الجيل، و«لهذا الطلب فقط» لا يدخل الجدول", async () => {
    // عميل يطلب قطعة بلا سعر لسيارته
    const customer = localExecutorFor(CUSTOMER);
    await customer.rpc("ensure_customer", { p_name: "عميل تسعير" });
    const submit = (key: string, itemRef: string, generationId: string) =>
      customer.rpc("submit_order", {
        payload: {
          idempotency_key: key,
          kind: "part",
          customer_name: "عميل تسعير",
          fulfillment: "pickup",
          items: [{ item_type: "part", item_ref: itemRef, grade: "first", quantity: 1, vehicle: { vehicle_slug: "toyota-land-cruiser", generation_id: generationId, label: "تويوتا لاندكروزر" } }],
          consent: { order_messages: true, text: "أوافق" },
        },
      });
    const request = await submit(`pr-test-${Date.now()}-a`, "coil", J200);
    expect(request.total).toBeNull();
    const leader = localExecutorFor(LEADER);
    const [open] = await leader.select("price_requests", { filters: [eq("request_id", request.id), eq("status", "open")] });
    expect(open).toMatchObject({ item_type: "part", item_ref: "coil", grade: "first", generation_id: J200 });

    as(LEADER);
    const version = await priceRequestsVersion();
    expect(version).not.toBe("");
    const resolved = await resolvePriceRequestAction({ price_request_id: open.id, price: 25000, scope: "generation", warranty_months: 6 });
    expect(resolved).toEqual({ ok: true, scope: "generation" });
    expect(revalidated.calls).toEqual([["prices"]]);
    expect(await priceRequestsVersion()).not.toBe(version);
    const [item] = await leader.select("request_items", { filters: [eq("request_id", request.id)] });
    expect(item).toMatchObject({ unit_price: 25000, warranty_months: 6 });
    expect((await priceRow("part", "coil", "first", J200))?.price).toBe(25000);
    // السعر العام يبقى بلا سعر (صف البذرة: متوفرة بلا سعر)
    expect((await priceRow("part", "coil", "first", null))?.price ?? null).toBeNull();
    // العميل التالي بنفس السيارة يجد السعر، وبجيل آخر يبقى «السعر بعد التأكيد»
    expect((await submit(`pr-test-${Date.now()}-b`, "coil", J200)).total).toBe(25000);
    const other = await submit(`pr-test-${Date.now()}-c`, "coil", J300);
    expect(other.total).toBeNull();

    // مرة ثانية على الطلب نفسه: لم يعد مفتوحاً
    const again = await resolvePriceRequestAction({ price_request_id: open.id, price: 1, scope: "general" });
    expect(again).toMatchObject({ ok: false, code: "not_open", error: DB_ERROR_TEXT.not_open });

    revalidated.calls.length = 0;
    const [second] = await leader.select("price_requests", { filters: [eq("request_id", other.id), eq("status", "open")] });
    expect(await resolvePriceRequestAction({ price_request_id: second.id, price: 27000, scope: "request" })).toEqual({ ok: true, scope: "request" });
    expect(revalidated.calls).toEqual([]);
    const general = await leader.select("prices", { filters: [eq("item_type", "part"), eq("item_ref", "coil"), eq("grade", "first"), isNull("generation_id")] });
    expect(general.every((p) => p.price === null)).toBe(true);
    expect(await priceRow("part", "coil", "first", J300)).toBeNull();
    const [priced] = await leader.select("request_items", { filters: [eq("request_id", other.id)] });
    expect(priced.unit_price).toBe(27000);
  });
});
