/**
 * التحقق في إتمام الطلب: بنود السلة بلا سعر، والعنوان المختصر والجوال بعد التطبيع، ورقم الهيكل، وطريقة
 * الاستلام وما تتطلبه (المدينة والعنوان للتوصيل)، والموافقة الإلزامية والتسويق المنفصل.
 */
import { describe, expect, it } from "vitest";
import { addressSchema, checkoutSchema, normalizeVin, orderIssues, ORDER_MESSAGES, parseCartItems, vinSchema } from "./order";

const CAMRY = { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "تويوتا كامري 2017-2024" };
const ITEM = { item_type: "part", item_ref: "headlamp", grade: "agency", quantity: 1, vehicle: CAMRY };
const ADDRESS = { recipient_name: "سعد", recipient_phone: "٠٥٥ ١٢٣ ٤٥٦٧", district: "الصفا", short_address: "jzna ١٢٣٤" };

function base(extra: Record<string, unknown> = {}) {
  return { idempotency_key: "3f2b6a9e-1c4d-4e8f-9a7b-2d5c6e7f8a9b", items: [ITEM], fulfillment: "pickup", consent: true, ...extra };
}

describe("بنود السلة", () => {
  it("يقبل القطعة بجودتها وكميتها وسيارتها، ويترك غير الصالح ولا يفشل السلة كلها", () => {
    const items = parseCartItems([
      ITEM,
      { ...ITEM, quantity: 2 },
      { ...ITEM, item_ref: "x y" },
      { ...ITEM, item_type: "key_set" },
      { ...ITEM, item_ref: "alternator", quantity: 0 },
      { ...ITEM, item_ref: "alternator", price: 1, vehicle: null },
      "junk",
    ]);
    expect(items).toEqual([
      { ...ITEM, quantity: 3 },
      { item_type: "part", item_ref: "alternator", grade: "agency", quantity: 1, vehicle: null },
    ]);
    // السعر لا يُقبل من المتصفح: يسقط من البند
    expect(items[1]).not.toHaveProperty("price");
    expect(parseCartItems("x")).toEqual([]);
  });
});

describe("العنوان", () => {
  it("يطبّع الجوال والعنوان المختصر (أرقام عربية وحروف صغيرة ومسافات)", () => {
    const parsed = addressSchema.parse({ ...ADDRESS, building_number: "١٢٣", street: "  ", postal_code: "" });
    expect(parsed).toMatchObject({ recipient_phone: "0551234567", short_address: "JZNA1234", building_number: "123", street: null, postal_code: null });
  });

  it("يرفض العنوان المختصر بغير صيغته والجوال غير السعودي والحي الفارغ", () => {
    const res = addressSchema.safeParse({ ...ADDRESS, short_address: "JZN1234", recipient_phone: "0123", district: " " });
    expect(res.success).toBe(false);
    if (res.success) return;
    const fields = Object.fromEntries(orderIssues(res.error).map((i) => [i.field, i.message]));
    expect(fields).toEqual({
      short_address: ORDER_MESSAGES.short_address,
      recipient_phone: ORDER_MESSAGES.recipient_phone,
      district: ORDER_MESSAGES.district,
    });
  });
});

describe("رقم الهيكل", () => {
  it("يُطبَّع ويُفحص، والفارغ null", () => {
    expect(normalizeVin("jtm-hv05j6 04123456")).toBe("JTMHV05J604123456");
    expect(vinSchema.parse(" jtmhv05j604123456 ")).toBe("JTMHV05J604123456");
    expect(vinSchema.parse("")).toBeNull();
    expect(vinSchema.parse(undefined)).toBeNull();
    expect(vinSchema.safeParse("JTMHV05J60412345O").success).toBe(false);
    expect(vinSchema.safeParse("SHORT").success).toBe(false);
  });
});

describe("إتمام الطلب", () => {
  it("الاستلام من المركز: البنود والموافقة فقط، والتسويق غير محدد افتراضياً", () => {
    const parsed = checkoutSchema.parse(base());
    expect(parsed).toMatchObject({ fulfillment: "pickup", city_id: null, vin: null, marketing: false, consent: true });
    expect(parsed.items).toHaveLength(1);
  });

  it("التوصيل يتطلب المدينة والعنوان", () => {
    const res = checkoutSchema.safeParse(base({ fulfillment: "ship" }));
    expect(res.success).toBe(false);
    if (res.success) return;
    expect(orderIssues(res.error).map((i) => i.field).sort()).toEqual(["address", "city_id"]);
    const ok = checkoutSchema.parse(base({ fulfillment: "ship", city_id: "jazan", address: ADDRESS, vin: "jtmhv05j604123456" }));
    expect(ok.address?.short_address).toBe("JZNA1234");
    expect(ok.vin).toBe("JTMHV05J604123456");
  });

  it("داخل حائل يتطلب العنوان بلا مدينة", () => {
    const res = checkoutSchema.safeParse(base({ fulfillment: "local" }));
    expect(res.success).toBe(false);
    expect(checkoutSchema.safeParse(base({ fulfillment: "local", address: ADDRESS })).success).toBe(true);
  });

  it("بلا موافقة رسائل الطلب يُرفض بنصها", () => {
    const res = checkoutSchema.safeParse(base({ consent: false }));
    expect(res.success).toBe(false);
    if (res.success) return;
    expect(orderIssues(res.error)).toEqual([{ field: "consent", message: ORDER_MESSAGES.consent }]);
  });

  it("السلة الفاضية ومفتاح الإرسال الناقص والطريقة الغريبة تُرفض", () => {
    expect(checkoutSchema.safeParse(base({ items: [] })).success).toBe(false);
    expect(checkoutSchema.safeParse(base({ idempotency_key: "x" })).success).toBe(false);
    expect(checkoutSchema.safeParse(base({ fulfillment: "drone" })).success).toBe(false);
    expect(checkoutSchema.safeParse(base({ city_id: "../etc" })).success).toBe(false);
  });

  it("البند المكرر في الإرسال يُجمع", () => {
    const parsed = checkoutSchema.parse(base({ items: [ITEM, { ...ITEM, quantity: 2 }] }));
    expect(parsed.items).toEqual([{ ...ITEM, quantity: 3 }]);
  });
});
