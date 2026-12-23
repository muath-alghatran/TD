import { describe, expect, it } from "vitest";
import {
  blockedItemsMessage,
  cartCartons,
  cartonChargeableKg,
  chargeableWeight,
  DEFAULT_SHIPPING_SETTINGS,
  findRate,
  fulfillmentOptions,
  kgToGrams,
  needsVin,
  orderDataGaps,
  packageChargeableKg,
  packageLane,
  planParcels,
  roundUpToStep,
  shippingBlockers,
  shippingQuote,
  volumetricKg,
  type ShippingCity,
  type ShippingPartType,
  type ShippingRate,
  type ShippingSettings,
} from "./shipping";

// كراتين ورسوم اختبار فقط، لا قيم حقيقية
const TYPES: ShippingPartType[] = [
  { key: "headlamp", name: "شمعة أمامية", default_box: { l: 70, w: 40, h: 35, weight_kg: 4 }, ship_policy: "ship" },
  { key: "alternator", name: "دينمو", default_box: { l: 30, w: 25, h: 20, weight_kg: 6 }, ship_policy: "ground_only" },
  { key: "starter", name: "سلف", default_box: { l: 25, w: 20, h: 20, weight_kg: 4 }, ship_policy: "ground_only" },
  { key: "sensors", name: "حساسات", default_box: { l: 15, w: 10, h: 10, weight_kg: 0.3 }, ship_policy: "ship", vin_exempt: true },
  { key: "battery", name: "بطارية", default_box: { l: 30, w: 20, h: 22, weight_kg: 18 }, ship_policy: "centre_only" },
  { key: "airbag", name: "إيرباق", default_box: null, ship_policy: "centre_only" },
  { key: "exhaust", name: "دبة شكمان", default_box: { l: 100, w: 30, h: 30, weight_kg: 8 }, ship_policy: "ship", separate_carton: true },
  { key: "radiator", name: "رديتر", default_box: { l: 80, w: 60, h: 15, weight_kg: 7 }, ship_policy: "freight" },
  { key: "front_shocks", name: "مساعدات أمامية", default_box: { l: 60, w: 20, h: 20, weight_kg: 5 }, ship_policy: "ship", carrier_approval_required: true },
  { key: "steering_rack", name: "علبة دركسون", default_box: { l: 120, w: 25, h: 25, weight_kg: 33 }, ship_policy: "ship" },
  { key: "brake_disc", name: "هوبات", default_box: { l: 35, w: 35, h: 15, weight_kg: 12 }, ship_policy: "ship" },
  { key: "fuel_pump", name: "طرمبة بنزين", default_box: null, ship_policy: "ship" },
];

const JAZAN: ShippingCity = { id: "jazan", name_ar: "جازان", active: true, fee_zone_id: "south" };
const ZONES = [{ id: "south", name: "الجنوب" }];
const TIERS: ShippingRate[] = [
  { fee_zone_id: "south", lane: "parcel", max_weight_kg: 5, fee: 3500 },
  { fee_zone_id: "south", lane: "parcel", max_weight_kg: 10, fee: 4500 },
  { fee_zone_id: "south", lane: "parcel", max_weight_kg: 20, fee: 6000 },
  { fee_zone_id: "south", lane: "parcel", max_weight_kg: 30, fee: 7500 },
  { fee_zone_id: "south", lane: "freight", max_weight_kg: 60, fee: 15000 },
  { fee_zone_id: "north", lane: "parcel", max_weight_kg: 30, fee: 9900 },
];
const SETTINGS: ShippingSettings = { ...DEFAULT_SHIPPING_SETTINGS, city_delivery_enabled: true };

const quote = (items: { item_ref: string; quantity: number; item_type?: string; status?: string }[], extra: Partial<Parameters<typeof shippingQuote>[0]> = {}) =>
  shippingQuote({ items, partTypes: TYPES, city: JAZAN, zones: ZONES, tiers: TIERS, settings: SETTINGS, at: "2026-12-16T10:00:00Z", ...extra });

describe("الوزن المحتسب", () => {
  it("شمعة في كرتون 70×40×35 بمعامل 5000 = 19.6 كجم، وبخطوة 1 كجم = 20", () => {
    const box = { l: 70, w: 40, h: 35, weight_kg: 4 };
    expect(volumetricKg(70 * 40 * 35, 5000)).toBe(19.6);
    expect(chargeableWeight([box], 5000, 0)).toBe(19.6);
    expect(chargeableWeight([box], 5000, 1)).toBe(20);
    expect(cartonChargeableKg(box, 5000, 0.5)).toBe(20);
  });

  it("الأكبر بين الفعلي والحجمي، لكل كرتون وحده", () => {
    expect(cartonChargeableKg({ l: 10, w: 10, h: 10, weight_kg: 2.2 }, 5000, 1)).toBe(3);
    expect(chargeableWeight([{ volume_cm3: 98000, weight_kg: 4 }, { l: 10, w: 10, h: 10, weight_kg: 2.2 }], 5000, 1)).toBe(23);
  });

  it("التقريب للأعلى بلا ضجيج الأعداد العشرية", () => {
    expect(roundUpToStep(20, 1)).toBe(20);
    expect(roundUpToStep(20.0000000001, 1)).toBe(20);
    expect(roundUpToStep(0.1 + 0.2, 0.1)).toBe(0.3);
    expect(roundUpToStep(20.01, 1)).toBe(21);
    expect(roundUpToStep(19.6, null)).toBe(19.6);
  });
});

describe("كراتين السلة", () => {
  it("كرتون واحد من مجموع الحجوم والأوزان", () => {
    const { cartons } = cartCartons(
      [
        { item_ref: "alternator", quantity: 1 },
        { item_ref: "starter", quantity: 2 },
      ],
      TYPES,
    );
    expect(cartons).toHaveLength(1);
    expect(cartons[0]).toMatchObject({
      volume_cm3: 15000 + 2 * 10000,
      weight_kg: 14,
      separate: false,
      items: [
        { item_ref: "alternator", quantity: 1 },
        { item_ref: "starter", quantity: 2 },
      ],
    });
  });

  it("«كرتون مستقل» لكل قطعة منه", () => {
    const { cartons } = cartCartons(
      [
        { item_ref: "exhaust", quantity: 2 },
        { item_ref: "sensors", quantity: 1 },
      ],
      TYPES,
    );
    expect(cartons.map((c) => c.separate)).toEqual([false, true, true]);
  });

  it("النوع بلا كرتون والمرجع المجهول والبند المحذوف", () => {
    const packing = cartCartons(
      [
        { item_ref: "fuel_pump", quantity: 1 },
        { item_ref: "x", quantity: 1 },
        { item_ref: "sensors", quantity: 1, status: "removed" } as never,
      ],
      TYPES,
    );
    expect(packing).toEqual({ cartons: [], missing_box: ["fuel_pump"], unknown: ["x"] });
  });
});

describe("planParcels — طرود لا تتجاوز 30 كجم", () => {
  it("الكرتون المجمّع فوق الحد يُقسم بأول ملاءمة تنازلية", () => {
    const { cartons } = cartCartons([{ item_ref: "brake_disc", quantity: 3 }], TYPES); // 3 × 12 = 36 كجم
    const parcels = planParcels(cartons, 30);
    expect(parcels.map((p) => p.chargeable_kg)).toEqual([24, 12]);
    expect(parcels.every((p) => !p.oversize)).toBe(true);
  });

  it("قطعة واحدة فوق الحد تبقى طرداً oversize", () => {
    const { cartons } = cartCartons(
      [
        { item_ref: "steering_rack", quantity: 1 },
        { item_ref: "brake_disc", quantity: 1 },
      ],
      TYPES,
    );
    const parcels = planParcels(cartons, 30);
    expect(parcels.map((p) => [p.chargeable_kg, p.oversize])).toEqual([
      [33, true],
      [12, false],
    ]);
  });

  it("تحت الحد طرد واحد كما هو", () => {
    const { cartons } = cartCartons([{ item_ref: "sensors", quantity: 4 }], TYPES);
    expect(planParcels(cartons)).toHaveLength(1);
  });
});

describe("shippingQuote — منطقة المدينة × شريحة الوزن المحتسب", () => {
  it("سلة لجازان بقطعتين: رسم واحد من المنطقة والشريحة", () => {
    const q = quote([
      { item_ref: "alternator", quantity: 1 },
      { item_ref: "starter", quantity: 1 },
    ]);
    expect(q.status).toBe("ok");
    expect(q.fee).toBe(4500); // 10 كجم ← شريحة حتى 10
    expect(q.basis).toMatchObject({ city_id: "jazan", zone_id: "south", zone_name: "الجنوب", lane: "parcel", chargeable_kg: 10, ground_only: true, rate_date: "2026-12-16" });
    expect(q.basis?.parcels).toHaveLength(1);
    expect(q.message).toBeNull();
  });

  it("شمعة لجازان: الوزن المحتسب من حجم الكرتون يحدد الشريحة", () => {
    const q = quote([{ item_ref: "headlamp", quantity: 1 }]);
    expect(q.basis?.chargeable_kg).toBe(20); // الفعلي 4 كجم، والحجمي 19.6
    expect(q.fee).toBe(6000);
    expect(q.basis?.ground_only).toBe(false);
  });

  it("بطارية مع التوصيل: يُمنع ويظهر السبب", () => {
    const q = quote([
      { item_ref: "battery", quantity: 1 },
      { item_ref: "headlamp", quantity: 1 },
    ]);
    expect(q).toMatchObject({ status: "blocked", fee: null, reason: "centre_only", basis: null });
    expect(q.blocked_items).toEqual([{ item_ref: "battery", name: "بطارية", reason: "centre_only" }]);
    expect(q.message).toBe("القطعة «بطارية» تُسلَّم في المركز فقط ولا تُشحن. اختر الاستلام من المركز أو التركيب عندنا.");
  });

  it("الإيرباق «المركز فقط» ولو بلا كرتون", () => {
    const q = quote([
      { item_ref: "airbag", quantity: 1 },
      { item_ref: "battery", quantity: 1 },
    ]);
    expect(q.reason).toBe("centre_only");
    expect(q.message).toContain("القطع «إيرباق» و«بطارية»");
  });

  it("التوصيل مطفأ يُرفض", () => {
    const q = quote([{ item_ref: "headlamp", quantity: 1 }], { settings: { ...SETTINGS, city_delivery_enabled: false } });
    expect(q).toMatchObject({ status: "blocked", reason: "delivery_disabled" });
  });

  it("المدينة غير المفعلة أو المجهولة تُرفض", () => {
    expect(quote([{ item_ref: "headlamp", quantity: 1 }], { city: { ...JAZAN, active: false } }).reason).toBe("city_inactive");
    expect(quote([{ item_ref: "headlamp", quantity: 1 }], { city: null }).reason).toBe("city_unknown");
  });

  it("النوع بلا كرتون افتراضي يمنع، والمنتظر موافقة الناقل يمنع", () => {
    expect(quote([{ item_ref: "fuel_pump", quantity: 1 }])).toMatchObject({ status: "blocked", reason: "missing_box" });
    const q = quote([{ item_ref: "front_shocks", quantity: 1 }]);
    expect(q).toMatchObject({ status: "blocked", reason: "carrier_approval" });
    expect(q.message).toBe("ما نقدر نشحن «مساعدات أمامية» حالياً. اختر الاستلام من المركز أو التركيب عندنا.");
  });

  it("بند غير القطع (طقم مفاتيح) لا يُشحن، والسلة الفاضية تُرفض", () => {
    expect(quote([{ item_ref: "ks-1", quantity: 1, item_type: "key_set" }]).reason).toBe("not_shippable");
    expect(quote([]).reason).toBe("empty");
    expect(quote([{ item_ref: "headlamp", quantity: 1, status: "unavailable" }]).reason).toBe("empty");
  });

  it("فوق 30 كجم قابل للتقسيم: طرود بمسار الطرود ورسومها مجموعة", () => {
    const q = quote([{ item_ref: "brake_disc", quantity: 3 }]);
    expect(q.basis?.lane).toBe("parcel");
    expect(q.basis?.parcels.map((p) => [p.chargeable_kg, p.fee])).toEqual([
      [24, 7500],
      [12, 6000],
    ]);
    expect(q.fee).toBe(13500);
    expect(q.basis?.chargeable_kg).toBe(36);
  });

  it("كرتون واحد فوق 30 ← شريحة نقل المدن للمنطقة", () => {
    const q = quote([
      { item_ref: "steering_rack", quantity: 1 },
      { item_ref: "brake_disc", quantity: 1 },
    ]);
    expect(q.basis?.lane).toBe("freight");
    expect(q.basis?.chargeable_kg).toBe(45);
    expect(q.basis?.rate_max_kg).toBe(60);
    expect(q.fee).toBe(15000);
  });

  it("نقل مدن بلا شريحة ← «طلب تسعير شحن» قبل الاعتماد", () => {
    const q = quote([{ item_ref: "steering_rack", quantity: 2 }]);
    expect(q).toMatchObject({ status: "needs_quote", fee: null, reason: "freight_quote", message: "رسوم الشحن بعد التأكيد." });
    expect(q.basis?.chargeable_kg).toBe(66);
  });

  it("النوع «نقل مدن» يأخذ مسار نقل المدن ولو خفّ وزنه", () => {
    const q = quote([{ item_ref: "radiator", quantity: 1 }]);
    expect(q.basis?.lane).toBe("freight");
    expect(q.fee).toBe(15000);
  });

  it("أطول ضلع فوق حد الناقل ← نقل مدن", () => {
    const q = quote([{ item_ref: "exhaust", quantity: 1 }], { settings: { ...SETTINGS, max_parcel_side_cm: 90 } });
    expect(q.basis?.lane).toBe("freight");
    expect(quote([{ item_ref: "exhaust", quantity: 1 }]).basis?.lane).toBe("parcel");
  });

  it("المدينة بلا منطقة، والوزن بلا شريحة ← «بعد التأكيد»", () => {
    expect(quote([{ item_ref: "headlamp", quantity: 1 }], { city: { ...JAZAN, fee_zone_id: null } })).toMatchObject({ status: "needs_quote", reason: "no_zone" });
    const noTiers = quote([{ item_ref: "headlamp", quantity: 1 }], { tiers: [] });
    expect(noTiers).toMatchObject({ status: "needs_quote", reason: "no_rate", fee: null });
    expect(noTiers.basis?.chargeable_kg).toBe(20);
  });

  it("حد الشحن المجاني (مطفأ افتراضياً)", () => {
    const items = [{ item_ref: "headlamp", quantity: 1 }];
    expect(quote(items, { items_subtotal: 500000 }).fee).toBe(6000);
    const free = quote(items, { items_subtotal: 500000, settings: { ...SETTINGS, free_shipping_threshold: 300000 } });
    expect(free).toMatchObject({ status: "ok", fee: 0 });
    expect(free.basis?.free_shipping).toBe(true);
    expect(quote(items, { items_subtotal: 100000, settings: { ...SETTINGS, free_shipping_threshold: 300000 } }).fee).toBe(6000);
  });

  it("معامل الوزن وخطوة التقريب من الإعدادات", () => {
    const q = quote([{ item_ref: "headlamp", quantity: 1 }], { settings: { ...SETTINGS, volumetric_divisor: 6000 } });
    expect(q.basis?.chargeable_kg).toBe(17); // 16.33 ← 17
    expect(q.fee).toBe(6000);
  });
});

describe("تواريخ سريان الشرائح", () => {
  const rates: ShippingRate[] = [
    { fee_zone_id: "south", lane: "parcel", max_weight_kg: 10, fee: 4500 },
    { fee_zone_id: "south", lane: "parcel", max_weight_kg: 10, fee: 5000, effective_from: "2027-01-01" },
    { fee_zone_id: "south", lane: "parcel", max_weight_kg: "20", fee: 6000 },
  ];

  it("الشريحة المؤجلة لا تسري قبل تاريخها، ثم تغلب", () => {
    expect(findRate(rates, "south", "parcel", 8, "2026-12-31T12:00:00Z")?.fee).toBe(4500);
    expect(findRate(rates, "south", "parcel", 8, "2027-01-01T12:00:00Z")?.fee).toBe(5000);
    expect(findRate(rates, "south", "parcel", 8)?.fee).toBe(5000);
  });

  it("أصغر حد أعلى يغطي الوزن، والحد نصاً مقبول", () => {
    expect(findRate(rates, "south", "parcel", 10, "2026-12-16T10:00:00Z")?.fee).toBe(4500);
    expect(findRate(rates, "south", "parcel", 10.5, "2026-12-16T10:00:00Z")?.fee).toBe(6000);
    expect(findRate(rates, "south", "parcel", 21, "2026-12-16T10:00:00Z")).toBeNull();
    expect(findRate(rates, "north", "parcel", 1)).toBeNull();
  });
});

describe("طرق الاستلام", () => {
  it("بطارية: التوصيل غير متاح بسببه، والاستلام والتركيب متاحان", () => {
    const options = fulfillmentOptions({
      items: [{ item_ref: "battery", quantity: 1 }],
      partTypes: TYPES,
      settings: { city_delivery_enabled: true, local_delivery_enabled: false },
    });
    expect(options.map((o) => [o.key, o.visible, o.available])).toEqual([
      ["fit", true, true],
      ["pickup", true, true],
      ["ship", true, false],
      ["local", false, false],
    ]);
    expect(options[2].reason).toContain("«بطارية»");
  });

  it("مع إطفاء التوصيل يختفي خياره", () => {
    const options = fulfillmentOptions({ items: [{ item_ref: "headlamp", quantity: 1 }], partTypes: TYPES, settings: { city_delivery_enabled: false } });
    expect(options.find((o) => o.key === "ship")).toEqual({ key: "ship", visible: false, available: false, reason: null });
  });

  it("التوصيل داخل حائل لا يحتاج كرتوناً، والمركز فقط يمنعه", () => {
    const fuel = fulfillmentOptions({ items: [{ item_ref: "fuel_pump", quantity: 1 }], partTypes: TYPES, settings: { city_delivery_enabled: true, local_delivery_enabled: true } });
    expect(fuel.find((o) => o.key === "ship")?.available).toBe(false);
    expect(fuel.find((o) => o.key === "local")?.available).toBe(true);
    const battery = fulfillmentOptions({ items: [{ item_ref: "battery", quantity: 1 }], partTypes: TYPES, settings: { city_delivery_enabled: true, local_delivery_enabled: true } });
    expect(battery.find((o) => o.key === "local")?.available).toBe(false);
  });

  it("أسباب المنع مرتبة: المركز فقط أولاً", () => {
    const blockers = shippingBlockers(
      [
        { item_ref: "fuel_pump", quantity: 1 },
        { item_ref: "battery", quantity: 2 },
        { item_ref: "battery", quantity: 1 },
      ],
      TYPES,
    );
    expect(blockers.map((b) => b.reason)).toEqual(["centre_only", "missing_box"]);
    expect(blockedItemsMessage([])).toBeNull();
  });
});

describe("رقم الهيكل و«بانتظار بيانات منك»", () => {
  const address = { recipient_name: "محمد", recipient_phone: "0551234567", city_id: "jazan", district: "الروضة", short_address: "JZNA1234" };

  it("مطلوب للتوصيل حسب الإعداد، والأنواع المعفاة تُستثنى", () => {
    const base = { partTypes: TYPES, settings: { vin_required_for_delivery: true } };
    expect(needsVin({ ...base, fulfillment: "ship", items: [{ item_ref: "headlamp", quantity: 1 }] })).toBe(true);
    expect(needsVin({ ...base, fulfillment: "ship", items: [{ item_ref: "sensors", quantity: 1 }] })).toBe(false);
    expect(needsVin({ ...base, fulfillment: "fit", items: [{ item_ref: "headlamp", quantity: 1 }] })).toBe(false);
    expect(needsVin({ ...base, fulfillment: "ship", items: [{ item_ref: "headlamp", quantity: 1 }], settings: { vin_required_for_delivery: false } })).toBe(false);
    expect(needsVin({ ...base, fulfillment: "ship", items: [{ item_ref: "headlamp", quantity: 1 }], settings: {} })).toBe(true);
  });

  it("نقص رقم الهيكل أو العنوان", () => {
    expect(orderDataGaps({ fulfillment: "ship", needs_vin: true, vin: null, address })).toEqual(["vin"]);
    expect(orderDataGaps({ fulfillment: "ship", needs_vin: true, vin: "jtmhv05j604123456", address })).toEqual([]);
    expect(orderDataGaps({ fulfillment: "ship", needs_vin: true, vin: "123", istimara_media_id: "m1", address })).toEqual([]);
    expect(orderDataGaps({ fulfillment: "ship", needs_vin: false, address: { ...address, short_address: "x" } })).toEqual(["address"]);
    expect(orderDataGaps({ fulfillment: "pickup", needs_vin: false, address: null })).toEqual([]);
  });
});

describe("الكرتون الفعلي عند التغليف", () => {
  it("الوزن المحتسب بالجرام والسنتيمتر", () => {
    expect(packageChargeableKg({ length_cm: 70, width_cm: 40, height_cm: 35, weight_g: 4200 }, 5000, 1)).toBe(20);
    expect(kgToGrams(19.6)).toBe(19600);
  });

  it("المسار بحدّي الناقل: الوزن وأطول ضلع", () => {
    const pkg = { length_cm: 70, width_cm: 40, height_cm: 35, weight_g: 4200 };
    expect(packageLane(pkg, { max_weight_kg: 30, max_side_cm: 120 })).toBe("parcel");
    expect(packageLane(pkg, { max_weight_kg: 15, max_side_cm: 120, divisor: 5000, step: 1 })).toBe("freight");
    expect(packageLane(pkg, { max_side_cm: 60 })).toBe("freight");
    expect(packageLane(pkg, {})).toBe("parcel");
  });
});
