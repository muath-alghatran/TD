import { describe, expect, it } from "vitest";
import type { CartItem } from "./cart";
import { buildOrderPreview, orderPromise, partPromiseLine, SHIPPING_PENDING_TEXT, type OrderTables } from "./preview";

const BOX = { l: 70, w: 40, h: 35, weight_kg: 5 };

function tables(over: Partial<OrderTables> = {}): OrderTables {
  return {
    partTypes: [
      { key: "headlamp", name: "شمعة أمامية", category_key: "lighting", default_box: BOX, ship_policy: "ship", separate_carton: false, carrier_approval_required: false, vin_exempt: false },
      { key: "battery", name: "بطارية", category_key: "battery", default_box: BOX, ship_policy: "centre_only", separate_carton: false, carrier_approval_required: false, vin_exempt: false },
      { key: "wiper", name: "مساحة", category_key: "body", default_box: BOX, ship_policy: "ship", separate_carton: false, carrier_approval_required: false, vin_exempt: true },
    ],
    grades: [{ key: "agency", name: "وكالة" }],
    prices: [
      { item_type: "part", item_ref: "headlamp", grade: "agency", generation_id: null, price: 45000, warranty_months: 6, available: true },
      { item_type: "part", item_ref: "headlamp", grade: "agency", generation_id: "g-special", price: 60000, warranty_months: null, available: true },
    ],
    warrantyRules: [],
    cities: [{ id: "jazan", name_ar: "جازان", region: "جازان", kind: "city", fee_zone_id: "z", delivery_method: { hail: "door", riyadh: "door" }, active: true }],
    zones: [{ id: "z", name: "جنوب" }],
    rates: [{ fee_zone_id: "z", lane: "parcel", max_weight_kg: 20, fee: 6000 }],
    lanes: [
      { city_id: "jazan", origin_id: "hail", ship_days_min: 3, ship_days_max: 5 },
      { city_id: "jazan", origin_id: "riyadh", ship_days_min: 2, ship_days_max: 4 },
    ],
    origins: [{ id: "hail", name: "حائل", city: "حائل" }],
    settings: {
      show_prices: true,
      city_delivery_enabled: true,
      local_delivery_enabled: false,
      vin_required_for_delivery: true,
      volumetric_divisor: 5000,
      weight_rounding_kg: 1,
      max_parcel_kg: 30,
      free_shipping_threshold: null,
      seasons: [],
    },
    supply: { min: 3, max: 4 },
    hailStock: {},
    ...over,
  };
}

const item = (item_ref: string, quantity = 1, generation_id: string | null = null): CartItem => ({
  item_type: "part",
  item_ref,
  grade: "agency",
  quantity,
  vehicle: generation_id ? { vehicle_slug: "v", generation_id, label: "سيارة" } : null,
});

describe("معاينة الطلب", () => {
  it("السعر حسب سيارة البند: سعر الجيل المخصص ثم العام ثم null", () => {
    const p = buildOrderPreview(tables(), { items: [item("headlamp", 2, "g-special"), item("headlamp", 1, "g-other"), item("wiper")], fulfillment: null, city_id: null });
    expect(p.lines.map((l) => [l.unit_price, l.price_scope])).toEqual([
      [60000, "generation"],
      [45000, "general"],
      [null, null],
    ]);
    // بند بلا سعر: المجموع «بعد التأكيد» والمسعّر منه ظاهر
    expect(p.subtotal).toMatchObject({ subtotal: null, priced_total: 165000, unpriced_count: 1 });
    expect(p.total).toBeNull();
  });

  it("إطفاء «إظهار الأسعار»: كل البنود بعد التأكيد", () => {
    const t = tables();
    const p = buildOrderPreview({ ...t, settings: { ...t.settings, show_prices: false } }, { items: [item("headlamp")], fulfillment: null, city_id: null });
    expect(p.lines[0].unit_price).toBeNull();
  });

  it("شمعة لجازان: الرسوم رقم واحد من الوزن المحتسب (20 كجم)، والإجمالي يجمعها، ورقم الهيكل مطلوب", () => {
    const p = buildOrderPreview(tables(), { items: [item("headlamp")], fulfillment: "ship", city_id: "jazan", at: new Date("2026-12-22T09:00:00Z") });
    expect(p.shipping).toMatchObject({ state: "ok", fee: 6000, free: false });
    expect(p.total).toBe(51000);
    expect(p.needs_vin).toBe(true);
    expect(p.promise?.range).toEqual({ min: 3, max: 9 });
  });

  it("المدينة قبل اختيارها: الرسوم تنتظر، والإجمالي ينتظر", () => {
    const p = buildOrderPreview(tables(), { items: [item("headlamp")], fulfillment: "ship", city_id: null });
    expect(p.shipping.state).toBe("choose_city");
    expect(p.total).toBeNull();
  });

  it("بطارية مع التوصيل: الخيار معطّل بسببه، والتركيب والاستلام متاحان", () => {
    const p = buildOrderPreview(tables(), { items: [item("battery"), item("headlamp")], fulfillment: "ship", city_id: "jazan" });
    const ship = p.options.find((o) => o.key === "ship");
    expect(ship).toMatchObject({ visible: true, available: false });
    expect(ship?.reason).toBeTruthy();
    expect(p.options.filter((o) => o.available).map((o) => o.key)).toEqual(["fit", "pickup"]);
    expect(p.shipping.state).toBe("blocked");
  });

  it("التوصيل مطفأ: الخيار لا يظهر أصلاً", () => {
    const t = tables();
    const p = buildOrderPreview({ ...t, settings: { ...t.settings, city_delivery_enabled: false } }, { items: [item("headlamp")], fulfillment: null, city_id: null });
    expect(p.options.find((o) => o.key === "ship")?.visible).toBe(false);
  });

  it("القطعة المعفاة من رقم الهيكل وحدها: لا يُطلب", () => {
    const p = buildOrderPreview(tables(), { items: [item("wiper")], fulfillment: "ship", city_id: "jazan" });
    expect(p.needs_vin).toBe(false);
  });

  it("موسم يوقف مدينة: التوصيل لها محظور بنص واضح", () => {
    const t = tables();
    const p = buildOrderPreview(
      { ...t, settings: { ...t.settings, seasons: [{ from: "2026-12-01", to: "2026-12-31", paused_cities: ["jazan"] }] } },
      { items: [item("headlamp")], fulfillment: "ship", city_id: "jazan", at: new Date("2026-12-22T09:00:00Z") },
    );
    expect(p.shipping).toMatchObject({ state: "blocked", reason: "city_paused" });
  });

  it("بند قطعة غير منشورة أو غير متوفرة لا يدخل البنود الصالحة", () => {
    const t = tables({ prices: [{ item_type: "part", item_ref: "headlamp", grade: "agency", generation_id: null, price: 45000, warranty_months: null, available: false }] });
    const p = buildOrderPreview(t, { items: [item("headlamp"), item("gone")], fulfillment: null, city_id: null });
    expect(p.lines.map((l) => l.state)).toEqual(["unavailable", "unpublished"]);
    expect(p.orderable).toHaveLength(0);
    expect(p.total).toBeNull();
  });
});

describe("الوعد", () => {
  it("في المركز: مدى التوريد، ومن مخزون حائل نفس اليوم", () => {
    const p = orderPromise({ fulfillment: "pickup", city: null, lanes: [], supply: { min: 3, max: 4 }, inHailStock: true });
    expect(p?.range).toEqual({ min: 0, max: 4 });
    expect(p?.likely_origin).toBe("hail");
  });

  it("سطر الوعد في صفحة القطعة: المصدر مجهول فالمدى يغطي المصدرين بنص محايد", () => {
    const line = partPromiseLine({ min: 3, max: 4 }, null);
    expect(line.text).toContain("نفس اليوم إذا كانت في مخزون حائل");
    expect(line.origin).toBe("من مخزون حائل أو من الرياض حسب التوفر");
    expect(partPromiseLine({ min: 3, max: 4 }, true).origin).toBe("المصدر المرجّح مخزون حائل");
  });

  it("نص الرسوم المعلّقة موحد", () => {
    expect(SHIPPING_PENDING_TEXT).toBe("بعد التأكيد");
  });
});
