/**
 * صفحة رسوم الشحن على القاعدة المحلية (PGlite): غير القائد يُرفض قبل القاعدة، والقائد ينشئ منطقة وشرائح
 * ويعدّل كرتون نوع قطعة وأعلامه، وتتحدث النتيجة في حاسبة الرسوم (shippingQuote) والموقع يُحدَّث بوسمي
 * الشحن والأسعار. مثال الشمعة: كرتون 70×40×35 = 19.6 كجم حجمي بمعامل 5000، يقرّب 20 كجم.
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
    revalidated.calls.push([...tags].sort());
    return { tags: [...tags], remote: "skipped" };
  },
}));

import { loadFeesPage } from "@/lib/db/admin/fees";
import { DB_ERROR_TEXT } from "@/lib/db/errors";
import { localExecutorFor } from "@/lib/db/exec";
import { LOCAL_STAFF, LOCAL_TEST_PHONES, authPhone, localLeaderActor, localTestUserId, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { shippingQuote, type ShippingRate } from "@/lib/domain/shipping";
import { deleteRateAction, deleteZoneAction, savePartShippingAction, saveRateAction, saveZoneAction } from "./fees";

const LEADER = localLeaderActor();
const LEADER_AAL1: Actor = { ...(LEADER as Extract<Actor, { role: "authenticated" }>), aal: "aal1" };
const SUPERVISOR: Actor = { role: "authenticated", sub: LOCAL_STAFF[1].id, aal: "aal1", email: staffEmail(LOCAL_STAFF[1].username) };
const CUSTOMER: Actor = { role: "authenticated", sub: localTestUserId(LOCAL_TEST_PHONES[8])!, phone: authPhone(LOCAL_TEST_PHONES[8]) };
const ANON: Actor = { role: "anon" };

function as(actor: Actor): void {
  session.actor = actor;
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

async function quoteFor(cityId: string, lines: { item_ref: string; quantity: number }[]) {
  const data = await loadFeesPage(localExecutorFor(LEADER));
  const city = data.cities.find((c) => c.id === cityId)!;
  const tiers: ShippingRate[] = data.zones.flatMap((z) => [...z.parcel, ...z.freight].map((r) => ({ fee_zone_id: z.id, lane: r.lane, max_weight_kg: r.max_weight_kg, fee: r.fee })));
  return shippingQuote({
    items: lines,
    partTypes: data.parts.map((p) => ({ key: p.key, default_box: p.default_box, ship_policy: p.ship_policy, separate_carton: p.separate_carton, carrier_approval_required: p.carrier_approval_required })),
    city: { id: city.id, active: true, fee_zone_id: city.fee_zone_id },
    zones: data.zones.map((z) => ({ id: z.id, name: z.name })),
    tiers,
    settings: {
      city_delivery_enabled: true,
      volumetric_divisor: data.settings.volumetric_divisor,
      weight_rounding_kg: data.settings.weight_rounding_kg,
      max_parcel_kg: data.settings.max_parcel_kg,
    },
  });
}

describe("غير القائد يُرفض", () => {
  for (const [name, actor, code] of [
    ["مشرف", SUPERVISOR, "leader_only"],
    ["قائد بلا تطبيق التحقق", LEADER_AAL1, "forbidden"],
    ["عميل", CUSTOMER, "not_authenticated"],
    ["زائر", ANON, "not_authenticated"],
  ] as const) {
    it(`${name}: كل Actions الرسوم مرفوضة ولا يتغير شيء`, async () => {
      as(LEADER);
      const before = await loadFeesPage(localExecutorFor(LEADER));
      as(actor);
      const results = await Promise.all([
        saveZoneAction({ name: "منطقة" }),
        deleteZoneAction({ id: "test-north" }),
        saveRateAction({ fee_zone_id: "test-north", lane: "parcel", max_weight_kg: "50", fee: "99" }),
        deleteRateAction({ id: "00000000-0000-4000-8000-000000000001" }),
        savePartShippingAction({ key: "headlamp", ship_policy: "centre_only", separate_carton: false, carrier_approval_required: false, default_box: null }),
      ]);
      for (const r of results) {
        expect(r.ok).toBe(false);
        if (!r.ok) {
          expect(r.code).toBe(code);
          expect(r.error).toBe(DB_ERROR_TEXT[code]);
        }
      }
      expect(revalidated.calls).toEqual([]);
      as(LEADER);
      expect(await loadFeesPage(localExecutorFor(LEADER))).toEqual(before);
    });
  }

  it("النداء المباشر على الجداول بجلسة المشرف: مناطق الرسوم وشرائحها لا تُكتب، وأعمدة شحن القطعة للقائد وحده", async () => {
    const db = localExecutorFor(SUPERVISOR);
    // المشرف بكل الصلاحيات القابلة للمنح: «fees» ليست قابلة للمنح، فتُرفض الكتابة
    await expect(db.insert("fee_zones", { id: "x-zone", name: "x", sort: 9 })).rejects.toMatchObject({ code: "42501" });
    await expect(db.update("part_types", { ship_policy: "centre_only" }, [{ column: "key", op: "eq", value: "headlamp" }])).rejects.toMatchObject({ code: "42501" });
  });
});

describe("القائد: منطقة وشرائح وكرتون وحاسبة", () => {
  it("ينشئ منطقة ويضيف شريحة جديدة فتظهر في الحاسبة، ويحدّث الموقع بوسمي الشحن والأسعار", async () => {
    as(LEADER);
    // الشمعة لجازان: كرتون 70×40×35 → حجمي 19.6 → محتسب 20 كجم → شريحة «حتى 20» في منطقة الجنوب = 6,000
    const before = await quoteFor("jazan", [{ item_ref: "headlamp", quantity: 1 }]);
    expect(before.status).toBe("ok");
    expect(before.basis?.chargeable_kg).toBe(20);
    expect(before.fee).toBe(6000);

    // الحد 20 موجود في المنطقة والمسار: يُرفض التكرار
    const added = await saveRateAction({ fee_zone_id: "test-south", lane: "parcel", max_weight_kg: "20", fee: "55" });
    expect(added).toMatchObject({ ok: false, code: "rate_exists" });

    const rate = await saveRateAction({ fee_zone_id: "test-south", lane: "parcel", max_weight_kg: "19.6", fee: "55.5" });
    expect(rate.ok).toBe(true);
    expect(revalidated.calls.at(-1)).toEqual(["prices", "shipping"]);
    // 19.6 كجم محتسب خطوة 1 = 20، فالشريحة 19.6 لا تغطيه: الرسم يبقى 6,000
    expect((await quoteFor("jazan", [{ item_ref: "headlamp", quantity: 1 }])).fee).toBe(6000);

    const data = await loadFeesPage(localExecutorFor(LEADER));
    const south = data.zones.find((z) => z.id === "test-south")!;
    const twenty = south.parcel.find((r) => r.max_weight_kg === 20)!;
    const updated = await saveRateAction({ id: twenty.id, fee_zone_id: "test-south", lane: "parcel", max_weight_kg: "20", fee: "61.25" });
    expect(updated.ok).toBe(true);
    expect((await quoteFor("jazan", [{ item_ref: "headlamp", quantity: 1 }])).fee).toBe(6125);

    const gone = await deleteRateAction({ id: twenty.id });
    expect(gone.ok).toBe(true);
    // بعد حذف شريحة 20 تغطي شريحة 30 الوزن المحتسب 20
    expect((await quoteFor("jazan", [{ item_ref: "headlamp", quantity: 1 }])).fee).toBe(8000);
  });

  it("منطقة جديدة: تُنشأ وتُعاد تسميتها، وحذفها يُرفض ما دام فيها مدن", async () => {
    as(LEADER);
    const created = await saveZoneAction({ name: "منطقة تجربة" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.zone_id).toMatch(/^zone-[0-9a-f]{6}$/);
    expect((await saveZoneAction({ id: created.zone_id, name: "منطقة تجربة 2" })).ok).toBe(true);
    const rate = await saveRateAction({ fee_zone_id: created.zone_id, lane: "freight", max_weight_kg: "150", fee: "400" });
    expect(rate.ok).toBe(true);
    expect(await deleteZoneAction({ id: "test-south" })).toMatchObject({ ok: false, code: "zone_in_use" });
    const removed = await deleteZoneAction({ id: created.zone_id });
    expect(removed).toMatchObject({ ok: true, rates: 1 });
    expect((await loadFeesPage(localExecutorFor(LEADER))).zones.some((z) => z.id === created.zone_id)).toBe(false);
  });

  it("تحقق المدخلات برسائل عربية", async () => {
    as(LEADER);
    expect(await saveZoneAction({ name: "  " })).toMatchObject({ ok: false, code: "invalid_entry" });
    expect(await saveRateAction({ fee_zone_id: "test-south", lane: "parcel", max_weight_kg: "0", fee: "5" })).toMatchObject({ ok: false, field: "max_weight_kg" });
    expect(await saveRateAction({ fee_zone_id: "test-south", lane: "parcel", max_weight_kg: "5", fee: "-1" })).toMatchObject({ ok: false, field: "fee" });
    expect(await saveRateAction({ fee_zone_id: "test-south", lane: "parcel", max_weight_kg: "5", fee: "1.234" })).toMatchObject({ ok: false, field: "fee" });
    expect(await savePartShippingAction({ key: "headlamp", ship_policy: "ship", separate_carton: false, carrier_approval_required: false, default_box: { l: "0", w: 1, h: 1, weight_kg: 1 } })).toMatchObject({ ok: false, field: "default_box.l" });
  });

  it("كرتون نوع القطعة وأعلامه: الشمعة 70×40×35 = 19.6 كجم، وتغيير الكرتون والمسار ينعكس على الحساب", async () => {
    as(LEADER);
    const q = await quoteFor("jazan", [{ item_ref: "headlamp", quantity: 1 }]);
    expect(q.basis?.parcels[0].actual_kg).toBe(5);
    expect(q.basis!.parcels[0].volume_cm3 / q.basis!.divisor).toBeCloseTo(19.6, 6);

    const saved = await savePartShippingAction({
      key: "headlamp",
      ship_policy: "ship",
      separate_carton: true,
      carrier_approval_required: false,
      default_box: { l: "50", w: "30", h: "20", weight_kg: "3.5" },
    });
    expect(saved).toMatchObject({ ok: true, key: "headlamp" });
    expect(revalidated.calls.at(-1)).toEqual(["content", "prices", "shipping"]);
    const row = (await loadFeesPage(localExecutorFor(LEADER))).parts.find((p) => p.key === "headlamp")!;
    expect(row.default_box).toEqual({ l: 50, w: 30, h: 20, weight_kg: 3.5 });
    expect(row.separate_carton).toBe(true);
    // 50×30×20 = 30,000 ÷ 5000 = 6 كجم حجمي → محتسب 6
    expect((await quoteFor("jazan", [{ item_ref: "headlamp", quantity: 1 }])).basis?.chargeable_kg).toBe(6);

    await savePartShippingAction({ key: "headlamp", ship_policy: "centre_only", separate_carton: false, carrier_approval_required: false, default_box: null });
    const blocked = await quoteFor("jazan", [{ item_ref: "headlamp", quantity: 1 }]);
    expect(blocked.status).toBe("blocked");
    expect(blocked.reason).toBe("centre_only");
    expect(await savePartShippingAction({ key: "no-such-type", ship_policy: "ship", separate_carton: false, carrier_approval_required: false, default_box: null })).toMatchObject({ ok: false, code: "not_found" });
  });
});
