import { describe, expect, it } from "vitest";
import {
  firstPriceIssue,
  halalasToInput,
  parseKmInput,
  parseMonthsInput,
  parseSarInput,
  PRICE_MESSAGES,
  resolvePriceRequestSchema,
  setCostSchema,
  setPriceSchema,
  setTowBandsSchema,
  towBandKey,
  towBandLabel,
  towBandsIssue,
} from "./prices";

describe("parseSarInput", () => {
  it("يحوّل الريال إلى هللات بلا كسور عائمة", () => {
    expect(parseSarInput("850")).toEqual({ ok: true, halalas: 85000 });
    expect(parseSarInput("19.99")).toEqual({ ok: true, halalas: 1999 });
    expect(parseSarInput("1,250.5")).toEqual({ ok: true, halalas: 125050 });
    expect(parseSarInput("٨٥٠")).toEqual({ ok: true, halalas: 85000 });
  });
  it("الفارغ = بلا سعر، والخطأ يرجع سببه", () => {
    expect(parseSarInput("  ")).toEqual({ ok: true, halalas: null });
    expect(parseSarInput("abc")).toEqual({ ok: false, reason: "format" });
    expect(parseSarInput("850,5")).toEqual({ ok: false, reason: "format" });
    expect(parseSarInput("1.234")).toEqual({ ok: false, reason: "format" });
    expect(parseSarInput("9999999")).toEqual({ ok: false, reason: "max" });
  });
  it("halalasToInput يعكسه", () => {
    expect(halalasToInput(85000)).toBe("850");
    expect(halalasToInput(1999)).toBe("19.99");
    expect(halalasToInput(null)).toBe("");
  });
});

describe("الأشهر والكيلومترات", () => {
  it("تقبل الأعداد الصحيحة وترفض غيرها", () => {
    expect(parseMonthsInput("12")).toEqual({ ok: true, months: 12 });
    expect(parseMonthsInput("")).toEqual({ ok: true, months: null });
    expect(parseMonthsInput("121").ok).toBe(false);
    expect(parseMonthsInput("1.5").ok).toBe(false);
    expect(parseKmInput("50")).toEqual({ ok: true, km: 50 });
    expect(parseKmInput("-1").ok).toBe(false);
  });
});

describe("المخططات", () => {
  it("setPriceSchema يرفض قيماً فارغة وأسعاراً سالبة", () => {
    const base = { item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null };
    expect(setPriceSchema.safeParse({ ...base, values: { price: 85000 } }).success).toBe(true);
    expect(setPriceSchema.safeParse({ ...base, values: {} }).success).toBe(false);
    expect(setPriceSchema.safeParse({ ...base, values: { price: -1 } }).success).toBe(false);
    expect(setPriceSchema.safeParse({ ...base, values: { price: 1.5 } }).success).toBe(false);
    expect(setPriceSchema.safeParse({ ...base, item_type: "cost", values: { price: 1 } }).success).toBe(false);
  });
  it("setCostSchema يطلب معرّفاً صحيحاً", () => {
    expect(setCostSchema.safeParse({ price_id: "nope", cost: 1 }).success).toBe(false);
    expect(setCostSchema.safeParse({ price_id: "6f1f0c4e-1d5a-4a8e-9a43-3c1d2b7e9f10", cost: null }).success).toBe(true);
  });
  it("resolvePriceRequestSchema يحصر النطاق", () => {
    const id = "6f1f0c4e-1d5a-4a8e-9a43-3c1d2b7e9f10";
    expect(resolvePriceRequestSchema.safeParse({ price_request_id: id, price: 100, scope: "general" }).success).toBe(true);
    const bad = resolvePriceRequestSchema.safeParse({ price_request_id: id, price: 100, scope: "everyone" });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(firstPriceIssue(bad.error).message).toBe(PRICE_MESSAGES.scope);
  });
});

describe("شرائح السطحة", () => {
  const inside = (key: string, from: number, to: number | null) => ({ key, label: key, scope: "inside" as const, km_from: from, km_to: to });
  it("تقبل شرائح متتالية وترفض التداخل والتكرار و«فأكثر» في الوسط", () => {
    expect(towBandsIssue([inside("a", 0, 10), inside("b", 10, null)])).toBeNull();
    expect(towBandsIssue([inside("a", 0, 10), inside("b", 5, 20)])?.message).toBe(PRICE_MESSAGES.band_overlap);
    expect(towBandsIssue([inside("a", 0, null), inside("b", 10, 20)])?.message).toBe(PRICE_MESSAGES.band_open);
    expect(towBandsIssue([inside("a", 0, 10), inside("a", 10, 20)])?.message).toBe(PRICE_MESSAGES.band_key);
  });
  it("المخطط يرفض النهاية قبل البداية، والقائمة الفارغة مقبولة", () => {
    expect(setTowBandsSchema.safeParse({ bands: [] }).success).toBe(true);
    expect(setTowBandsSchema.safeParse({ bands: [inside("a", 10, 5)] }).success).toBe(false);
  });
  it("المفتاح والاسم يتولدان من المدى", () => {
    expect(towBandKey("inside", 0, 10)).toBe("in_hail:0-10");
    expect(towBandKey("outside", 50, null)).toBe("out_hail:50-plus");
    expect(towBandKey("inside", 0, 10, new Set(["in_hail:0-10"]))).toBe("in_hail:0-10-2");
    expect(towBandLabel("inside", 0, 10)).toBe("داخل حائل حتى 10 كم");
    expect(towBandLabel("outside", 50, 100, "المدينة")).toBe("خارج المدينة من 50 إلى 100 كم");
  });
});
