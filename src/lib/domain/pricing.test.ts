import { describe, expect, it } from "vitest";
import { WARRANTY_RULES } from "@/data/warranty-rules";
import {
  allowedPaymentTypes,
  amountDue,
  cartSubtotal,
  CHOOSE_VEHICLE_TEXT,
  depositAmount,
  discountValue,
  isMarginLow,
  lineTotal,
  marginPercent,
  orderTotal,
  PRICE_PENDING_TEXT,
  priceDisplay,
  priceKeyString,
  resolvePrice,
  resolveWarranty,
  vatFromInclusive,
  type PriceRow,
} from "./pricing";

// قيم اختبار فقط، لا أسعار حقيقية
const J200 = "toyota-land-cruiser-j200";
const J300 = "toyota-land-cruiser-j300";
const ROWS: PriceRow[] = [
  { item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null, price: 90000, warranty_months: 12, available: true },
  { item_type: "part", item_ref: "alternator", grade: "agency", generation_id: J200, price: 120000, warranty_months: null, available: true },
  { item_type: "part", item_ref: "alternator", grade: "first", generation_id: null, price: null, warranty_months: 6, available: null },
  { item_type: "part", item_ref: "starter", grade: "agency", generation_id: J300, price: null, warranty_months: 3, available: false },
  { item_type: "part", item_ref: "starter", grade: "agency", generation_id: null, price: 70000, warranty_months: null, available: true },
  { item_type: "labor", item_ref: "alignment", grade: null, generation_id: null, price: 15000, warranty_months: null, available: null },
];

describe("resolvePrice — الجيل المخصص ثم العام ثم «بعد التأكيد»", () => {
  it("عميل بالجيل المخصص يرى التخصيص، وبجيل آخر يرى العام", () => {
    expect(resolvePrice(ROWS, { item_type: "part", item_ref: "alternator", grade: "agency", generation_id: J200 })).toMatchObject({
      price: 120000,
      source: "generation",
    });
    expect(resolvePrice(ROWS, { item_type: "part", item_ref: "alternator", grade: "agency", generation_id: J300 })).toMatchObject({
      price: 90000,
      source: "general",
    });
    expect(resolvePrice(ROWS, { item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null })).toMatchObject({
      price: 90000,
      source: "general",
    });
  });

  it("صف الجيل بسعر null يرجع للعام", () => {
    expect(resolvePrice(ROWS, { item_type: "part", item_ref: "starter", grade: "agency", generation_id: J300 })).toMatchObject({
      price: 70000,
      source: "general",
      available: true,
    });
  });

  it("بلا سعر عام ولا مخصص ← null", () => {
    expect(resolvePrice(ROWS, { item_type: "part", item_ref: "alternator", grade: "first", generation_id: J200 })).toEqual({
      price: null,
      source: null,
      row: null,
      available: null,
    });
    expect(resolvePrice(ROWS, { item_type: "part", item_ref: "battery", grade: "agency", generation_id: null }).price).toBeNull();
  });

  it("الجودة تطابق حرفياً، والبنود بلا جودة (شغل اليد)", () => {
    expect(resolvePrice(ROWS, { item_type: "labor", item_ref: "alignment", grade: null, generation_id: J200 }).price).toBe(15000);
    expect(resolvePrice(ROWS, { item_type: "labor", item_ref: "alignment", grade: "agency", generation_id: null }).price).toBeNull();
    expect(resolvePrice(ROWS, { item_type: "part", item_ref: "alignment", grade: null, generation_id: null }).price).toBeNull();
  });
});

describe("resolveWarranty — صف السعر المختار ثم warranty_rules", () => {
  const rules = [{ category_key: "electrical", grade_key: "agency", months: 9 }] as const;

  it("من صف السعر المختار إن وُجد", () => {
    const resolved = resolvePrice(ROWS, { item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null });
    expect(resolveWarranty(resolved, { category_key: "electrical", grade: "agency" }, rules)).toBe(12);
  });

  it("الصف المختار بلا ضمان ← قاعدة الفئة والجودة", () => {
    const resolved = resolvePrice(ROWS, { item_type: "part", item_ref: "alternator", grade: "agency", generation_id: J200 });
    expect(resolveWarranty(resolved, { category_key: "electrical", grade: "agency" }, rules)).toBe(9);
  });

  it("بلا سعر ← قاعدة الفئة، لا ضمان صف بلا سعر", () => {
    const resolved = resolvePrice(ROWS, { item_type: "part", item_ref: "alternator", grade: "first", generation_id: null });
    expect(resolveWarranty(resolved, { category_key: "electrical", grade: "first" }, rules)).toBeNull();
  });

  it("المدد الحالية في src/data كلها null", () => {
    expect(resolveWarranty(null, { category_key: "electrical", grade: "agency" }, WARRANTY_RULES)).toBeNull();
  });

  it("ما ليس قطعة: من صفه فقط", () => {
    expect(resolveWarranty(null, null, rules)).toBeNull();
    expect(resolveWarranty({ row: { ...ROWS[5], warranty_months: 1 } }, null, rules)).toBe(1);
  });
});

describe("المجاميع", () => {
  it("مجموع البند", () => {
    expect(lineTotal(45000, 2)).toBe(90000);
    expect(lineTotal(null, 2)).toBeNull();
    expect(lineTotal(45000, 0)).toBe(0);
  });

  it("مجموع السلة: null إذا فيه بند نشط بلا سعر، والمحذوف لا يُحسب", () => {
    expect(cartSubtotal([{ unit_price: 45000, quantity: 2 }, { unit_price: 12000, quantity: 1 }])).toEqual({
      subtotal: 102000,
      priced_total: 102000,
      unpriced_count: 0,
      active_count: 2,
    });
    expect(cartSubtotal([{ unit_price: 45000, quantity: 1 }, { unit_price: null, quantity: 1 }]).subtotal).toBeNull();
    expect(cartSubtotal([{ unit_price: 45000, quantity: 1 }, { unit_price: null, quantity: 1, status: "removed" }]).subtotal).toBe(45000);
    expect(cartSubtotal([]).subtotal).toBe(0);
  });

  it("الإجمالي بالشحن والخصم، و«بعد التأكيد» ما دام جزء ناقصاً", () => {
    expect(orderTotal({ items_subtotal: 102000, shipping_fee: 3500, discount_amount: 1000, needs_shipping_fee: true })).toBe(104500);
    expect(orderTotal({ items_subtotal: 102000, shipping_fee: null, needs_shipping_fee: true })).toBeNull();
    expect(orderTotal({ items_subtotal: 102000, shipping_fee: null, needs_shipping_fee: false })).toBe(102000);
    expect(orderTotal({ items_subtotal: null, shipping_fee: 3500, needs_shipping_fee: true })).toBeNull();
    expect(orderTotal({ items_subtotal: 1000, shipping_fee: 0, discount_amount: 5000, needs_shipping_fee: false })).toBe(0);
  });

  it("الخصم بمبلغ أو نسبة ولا يتجاوز الأساس", () => {
    expect(discountValue(10000, { amount: 1500 })).toBe(1500);
    expect(discountValue(10000, { percent: 10 })).toBe(1000);
    expect(discountValue(10000, { amount: 20000 })).toBe(10000);
    expect(discountValue(10000, null)).toBe(0);
  });
});

describe("نوع المبلغ عند الاعتماد", () => {
  it("التوصيل كامل فقط", () => {
    expect(allowedPaymentTypes({ fulfillment: "ship", deposit_percent: 30 })).toEqual(["full"]);
    expect(allowedPaymentTypes({ fulfillment: "local", deposit_percent: 30 })).toEqual(["full"]);
  });

  it("العربون يظهر بنسبة القائد فقط", () => {
    expect(allowedPaymentTypes({ fulfillment: "fit", deposit_percent: null })).toEqual(["full", "cash"]);
    expect(allowedPaymentTypes({ fulfillment: "fit", deposit_percent: 30 })).toEqual(["full", "deposit", "cash"]);
    expect(allowedPaymentTypes({ fulfillment: null, deposit_percent: 30 })).toEqual(["full", "deposit", "cash"]);
  });

  it("المبلغ المطلوب", () => {
    expect(depositAmount(104500, 30)).toBe(31350);
    expect(amountDue({ total: 104500, payment_type: "deposit", deposit_percent: 30 })).toBe(31350);
    expect(amountDue({ total: 104500, payment_type: "deposit", deposit_percent: null })).toBeNull();
    expect(amountDue({ total: 104500, payment_type: "cash" })).toBe(104500);
    expect(amountDue({ total: null, payment_type: "full" })).toBeNull();
  });
});

describe("الهامش وتنبيه المشرف (القرار 13)", () => {
  it("الهامش نسبةً من السعر", () => {
    expect(marginPercent(100000, 80000)).toBeCloseTo(20, 10);
    expect(marginPercent(null, 80000)).toBeNull();
    expect(marginPercent(0, 0)).toBeNull();
  });

  it("بلا حد لا تنبيه", () => {
    expect(isMarginLow(100000, 95000, null)).toBe(false);
    expect(isMarginLow(100000, 95000, 10)).toBe(true);
    expect(isMarginLow(100000, 80000, 10)).toBe(false);
    expect(isMarginLow(100000, null, 10)).toBe(false);
  });
});

describe("ما يظهر للعميل مكان السعر", () => {
  it("قبل اختيار السيارة، وبعدها، وبلا سعر، ومع إطفاء الإظهار", () => {
    expect(priceDisplay({ price: 90000, show_prices: true, needs_vehicle: true, has_vehicle: false })).toEqual({ state: "choose_vehicle", text: CHOOSE_VEHICLE_TEXT });
    expect(priceDisplay({ price: 90000, show_prices: true, needs_vehicle: true, has_vehicle: true })).toEqual({ state: "price", amount: 90000 });
    expect(priceDisplay({ price: null, show_prices: true, needs_vehicle: true, has_vehicle: true })).toEqual({ state: "pending", text: PRICE_PENDING_TEXT });
    expect(priceDisplay({ price: 90000, show_prices: false, needs_vehicle: true, has_vehicle: false })).toEqual({ state: "pending", text: PRICE_PENDING_TEXT });
    expect(priceDisplay({ price: 15000, show_prices: true })).toEqual({ state: "price", amount: 15000 });
  });

  it("النص الموحد", () => {
    expect(PRICE_PENDING_TEXT).toBe("السعر بعد التأكيد");
    expect(CHOOSE_VEHICLE_TEXT).toBe("اختر سيارتك لعرض السعر");
  });
});

describe("مساعدات", () => {
  it("مفتاح نصي ثابت للسعر", () => {
    expect(priceKeyString({ item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null })).toBe("part|alternator|agency|");
  });

  it("الضريبة من داخل السعر متاحة من ملف السعر", () => {
    expect(vatFromInclusive(11500)).toBe(1500);
  });
});
