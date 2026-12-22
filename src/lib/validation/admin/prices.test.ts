import { describe, expect, it } from "vitest";
import {
  MAX_PRICE_HALALAS,
  PRICE_MESSAGES,
  firstPriceIssue,
  halalasToInput,
  parseKmInput,
  parseMonthsInput,
  parseSarInput,
  resolvePriceRequestSchema,
  setCostSchema,
  setModelPriceSchema,
  setPriceSchema,
  setTowBandsSchema,
  setWarrantySchema,
  towBandKey,
  towBandLabel,
  towBandsIssue,
  type TowBandInput,
} from "./prices";

describe("تحويل ما يكتبه القائد إلى هللات", () => {
  it("ريال بأرقام لاتينية أو عربية، وفواصل الآلاف في مواضعها، وهللتان على الأكثر", () => {
    expect(parseSarInput("850")).toEqual({ ok: true, halalas: 85000 });
    expect(parseSarInput(" ١٬٢٥٠٫٥ ")).toEqual({ ok: true, halalas: 125050 });
    expect(parseSarInput("1,250.50")).toEqual({ ok: true, halalas: 125050 });
    expect(parseSarInput("۱۲۳")).toEqual({ ok: true, halalas: 12300 });
    expect(parseSarInput("0")).toEqual({ ok: true, halalas: 0 });
    expect(parseSarInput("")).toEqual({ ok: true, halalas: null });
    expect(parseSarInput("   ")).toEqual({ ok: true, halalas: null });
  });

  it("بلا كسور عائمة: 19.99 ريال = 1999 هللة بالضبط", () => {
    expect(parseSarInput("19.99")).toEqual({ ok: true, halalas: 1999 });
    expect(parseSarInput("0.07")).toEqual({ ok: true, halalas: 7 });
    expect(parseSarInput("1.1")).toEqual({ ok: true, halalas: 110 });
    expect(parseSarInput("4.35")).toEqual({ ok: true, halalas: 435 });
  });

  it("ما لا يُفهم يُرفض ولا يُخمَّن: فاصلة في غير موضعها، وسالب، وثلاث خانات عشرية، وحروف", () => {
    for (const bad of ["850,5", "1,25", "-5", "1.234", "abc", "12 ر.س", "1e3", ".", "1..2", "12,345,6"]) {
      expect(parseSarInput(bad), bad).toEqual({ ok: false, reason: "format" });
    }
    expect(parseSarInput("999999.99")).toEqual({ ok: true, halalas: MAX_PRICE_HALALAS });
    expect(parseSarInput("1000000")).toEqual({ ok: false, reason: "max" });
  });

  it("قيمة الحقل من الهللات ترجع نفسها بعد القراءة", () => {
    expect(halalasToInput(85000)).toBe("850");
    expect(halalasToInput(125050)).toBe("1250.50");
    expect(halalasToInput(7)).toBe("0.07");
    expect(halalasToInput(0)).toBe("0");
    expect(halalasToInput(null)).toBe("");
    for (const h of [0, 1, 99, 100, 1999, 85000, 125050, MAX_PRICE_HALALAS]) expect(parseSarInput(halalasToInput(h))).toEqual({ ok: true, halalas: h });
  });

  it("الأشهر والكيلومترات أعداد صحيحة في حدودها", () => {
    expect(parseMonthsInput("١٢")).toEqual({ ok: true, months: 12 });
    expect(parseMonthsInput("")).toEqual({ ok: true, months: null });
    expect(parseMonthsInput("0")).toEqual({ ok: true, months: 0 });
    expect(parseMonthsInput("120")).toEqual({ ok: true, months: 120 });
    for (const bad of ["121", "1.5", "-1", "سنة"]) expect(parseMonthsInput(bad), bad).toEqual({ ok: false });
    expect(parseKmInput("50")).toEqual({ ok: true, km: 50 });
    expect(parseKmInput("")).toEqual({ ok: true, km: null });
    expect(parseKmInput("5000")).toEqual({ ok: true, km: 5000 });
    for (const bad of ["5001", "2.5", "-3", "كم"]) expect(parseKmInput(bad), bad).toEqual({ ok: false });
  });
});

describe("مخططات الأسعار", () => {
  const base = { item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null };

  it("set_price: الحقل الموجود يُكتب وnull يمسحه، ولا تمر التكلفة ولا القيم الفارغة", () => {
    expect(setPriceSchema.safeParse({ ...base, values: { price: 85000 } }).success).toBe(true);
    expect(setPriceSchema.safeParse({ ...base, values: { price: null, warranty_months: null, available: null } }).success).toBe(true);
    expect(setPriceSchema.safeParse({ ...base, generation_id: "toyota-land-cruiser-j200", values: { available: false } }).success).toBe(true);

    const cost = setPriceSchema.safeParse({ ...base, values: { price: 1, cost: 1 } });
    expect(cost.success).toBe(false);
    const empty = setPriceSchema.safeParse({ ...base, values: {} });
    expect(empty.success).toBe(false);
    if (!empty.success) expect(firstPriceIssue(empty.error)).toEqual({ message: PRICE_MESSAGES.nothing, field: "values" });

    const fraction = setPriceSchema.safeParse({ ...base, values: { price: 10.5 } });
    expect(fraction.success).toBe(false);
    if (!fraction.success) expect(firstPriceIssue(fraction.error)).toEqual({ message: PRICE_MESSAGES.price, field: "price" });
    const huge = setPriceSchema.safeParse({ ...base, values: { price: MAX_PRICE_HALALAS + 1 } });
    if (!huge.success) expect(firstPriceIssue(huge.error).message).toBe(PRICE_MESSAGES.price_max);
    expect(huge.success).toBe(false);
    const text = setPriceSchema.safeParse({ ...base, values: { price: "850" } });
    expect(text.success).toBe(false);
    const months = setPriceSchema.safeParse({ ...base, values: { warranty_months: 121 } });
    if (!months.success) expect(firstPriceIssue(months.error)).toEqual({ message: PRICE_MESSAGES.warranty, field: "warranty_months" });
    expect(months.success).toBe(false);

    expect(setPriceSchema.safeParse({ ...base, item_type: "shipping", values: { price: 1 } }).success).toBe(false);
    expect(setPriceSchema.safeParse({ ...base, item_ref: "", values: { price: 1 } }).success).toBe(false);
    expect(setPriceSchema.safeParse({ ...base, grade: undefined, values: { price: 1 } }).success).toBe(false);
  });

  it("تطبيق على الموديل للقطع وشغل اليد فقط، وبموديل", () => {
    expect(setModelPriceSchema.safeParse({ item_type: "labor", item_ref: "alignment", grade: null, vehicle_slug: "toyota-land-cruiser", values: { price: 1 } }).success).toBe(true);
    expect(setModelPriceSchema.safeParse({ item_type: "key_set", item_ref: "x", grade: null, vehicle_slug: "toyota-land-cruiser", values: { price: 1 } }).success).toBe(false);
    const noVehicle = setModelPriceSchema.safeParse({ item_type: "part", item_ref: "alternator", grade: "agency", vehicle_slug: "", values: { price: 1 } });
    expect(noVehicle.success).toBe(false);
    if (!noVehicle.success) expect(firstPriceIssue(noVehicle.error)).toEqual({ message: PRICE_MESSAGES.vehicle, field: "vehicle_slug" });
  });

  it("التكلفة وطلب التسعير والضمان", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(setCostSchema.safeParse({ price_id: id, cost: 50000 }).success).toBe(true);
    expect(setCostSchema.safeParse({ price_id: id, cost: null }).success).toBe(true);
    expect(setCostSchema.safeParse({ price_id: "x", cost: 1 }).success).toBe(false);
    const cost = setCostSchema.safeParse({ price_id: id, cost: -1 });
    if (!cost.success) expect(firstPriceIssue(cost.error).message).toBe(PRICE_MESSAGES.cost);
    expect(cost.success).toBe(false);

    expect(resolvePriceRequestSchema.safeParse({ price_request_id: id, price: 25000, scope: "generation" }).success).toBe(true);
    expect(resolvePriceRequestSchema.safeParse({ price_request_id: id, price: 25000, scope: "request", warranty_months: 6 }).success).toBe(true);
    expect(resolvePriceRequestSchema.safeParse({ price_request_id: id, price: null, scope: "general" }).success).toBe(false);
    const scope = resolvePriceRequestSchema.safeParse({ price_request_id: id, price: 1, scope: "all" });
    if (!scope.success) expect(firstPriceIssue(scope.error)).toEqual({ message: PRICE_MESSAGES.scope, field: "scope" });
    expect(scope.success).toBe(false);

    expect(setWarrantySchema.safeParse({ category_key: "electrical", grade_key: "agency", months: 12 }).success).toBe(true);
    expect(setWarrantySchema.safeParse({ category_key: "electrical", grade_key: "agency", months: null }).success).toBe(true);
    expect(setWarrantySchema.safeParse({ category_key: "electrical", grade_key: "agency", months: 1.5 }).success).toBe(false);
  });
});

describe("شرائح السطحة", () => {
  const band = (key: string, scope: "inside" | "outside", from: number, to: number | null): TowBandInput => ({ key, label: towBandLabel(scope, from, to), scope, km_from: from, km_to: to });

  it("المفتاح من النطاق والمدى، وبلاحقة إن تكرر، والاسم المقترح سرد واضح", () => {
    expect(towBandKey("inside", 0, 10)).toBe("in_hail:0-10");
    expect(towBandKey("outside", 50, null)).toBe("out_hail:50-plus");
    expect(towBandKey("inside", 0, 10, new Set(["in_hail:0-10"]))).toBe("in_hail:0-10-2");
    expect(towBandKey("inside", 0, 10, new Set(["in_hail:0-10", "in_hail:0-10-2"]))).toBe("in_hail:0-10-3");
    expect(towBandLabel("inside", 0, 10)).toBe("داخل حائل حتى 10 كم");
    expect(towBandLabel("outside", 50, 100)).toBe("خارج حائل من 50 إلى 100 كم");
    expect(towBandLabel("outside", 100, null)).toBe("خارج حائل فوق 100 كم");
    expect(towBandLabel("inside", 0, null)).toBe("داخل حائل");
  });

  it("الترتيب الصحيح يمر: متصلة أو بفجوة، و«فأكثر» آخر شريحة، والنطاقان مستقلان", () => {
    const bands = [band("a", "inside", 0, 10), band("b", "inside", 10, null), band("c", "outside", 0, 50), band("d", "outside", 60, 100)];
    expect(towBandsIssue(bands)).toBeNull();
    expect(setTowBandsSchema.safeParse({ bands }).success).toBe(true);
    expect(setTowBandsSchema.safeParse({ bands: [] }).success).toBe(true);
  });

  it("المكرر والمتداخل و«فأكثر» قبل غيرها والمدى المقلوب تُرفض برسالتها", () => {
    expect(towBandsIssue([band("a", "inside", 0, 10), band("a", "outside", 0, 10)])).toEqual({ key: "a", message: PRICE_MESSAGES.band_key });
    expect(towBandsIssue([band("a", "inside", 0, 10), band("b", "inside", 5, 20)])).toEqual({ key: "b", message: PRICE_MESSAGES.band_overlap });
    expect(towBandsIssue([band("a", "inside", 0, null), band("b", "inside", 20, 30)])).toEqual({ key: "a", message: PRICE_MESSAGES.band_open });

    const reversed = setTowBandsSchema.safeParse({ bands: [{ ...band("a", "inside", 10, 20), km_to: 10 }] });
    expect(reversed.success).toBe(false);
    if (!reversed.success) expect(firstPriceIssue(reversed.error)).toEqual({ message: PRICE_MESSAGES.band_to, field: "km_to" });
    const badKey = setTowBandsSchema.safeParse({ bands: [{ ...band("a", "inside", 0, 10), key: "Bad Key" }] });
    expect(badKey.success).toBe(false);
    const noLabel = setTowBandsSchema.safeParse({ bands: [{ ...band("a", "inside", 0, 10), label: "  " }] });
    if (!noLabel.success) expect(firstPriceIssue(noLabel.error).message).toBe(PRICE_MESSAGES.band_label);
    expect(noLabel.success).toBe(false);
    const overlap = setTowBandsSchema.safeParse({ bands: [band("a", "inside", 0, 10), band("b", "inside", 5, 20)] });
    if (!overlap.success) expect(firstPriceIssue(overlap.error).message).toBe(PRICE_MESSAGES.band_overlap);
    expect(overlap.success).toBe(false);
    const many = setTowBandsSchema.safeParse({ bands: Array.from({ length: 41 }, (_, i) => band(`k${i}`, "inside", i * 10, i * 10 + 10)) });
    if (!many.success) expect(firstPriceIssue(many.error).message).toBe(PRICE_MESSAGES.bands_max);
    expect(many.success).toBe(false);
  });
});
