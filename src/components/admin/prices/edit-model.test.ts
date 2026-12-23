import { describe, expect, it } from "vitest";
import { PRICE_MESSAGES } from "@/lib/validation/admin/prices";
import { draftOf, readDraft, savedSummary } from "./edit-model";

const ALL = { warranty: true, availability: true };
const CURRENT = { price: 85000, warranty_months: 6, available: true };

describe("نموذج تعديل السعر", () => {
  it("الحقول تبدأ من القيم الحالية", () => {
    expect(draftOf(CURRENT)).toEqual({ price: "850", warranty: "6", available: "true" });
    expect(draftOf({ price: 125050, warranty_months: null, available: false })).toEqual({ price: "1250.50", warranty: "", available: "false" });
    expect(draftOf(null)).toEqual({ price: "", warranty: "", available: "" });
  });

  it("بلا تغيير: قائمة فارغة ولا قيم تُرسل", () => {
    const same = readDraft(draftOf(CURRENT), CURRENT, ALL);
    expect(same).toEqual({ ok: true, values: {}, previous: {}, changes: [] });
    // كتابة أخرى للقيمة نفسها ليست تغييراً
    expect(readDraft({ price: "٨٥٠.٠٠", warranty: "٦", available: "true" }, CURRENT, ALL)).toMatchObject({ ok: true, changes: [] });
  });

  it("المتغير فقط يُرسل، بسطور القديم والجديد وقيم التراجع", () => {
    const result = readDraft({ price: "900", warranty: "", available: "false" }, CURRENT, ALL);
    expect(result).toEqual({
      ok: true,
      values: { price: 90000, warranty_months: null, available: false },
      previous: { price: 85000, warranty_months: 6, available: true },
      changes: [
        { field: "price", label: "السعر", from: "850 ر.س", to: "900 ر.س" },
        { field: "warranty_months", label: "الضمان", from: "6 أشهر", to: "حسب جدول الضمان" },
        { field: "available", label: "التوفر", from: "متوفرة بالطلب", to: "غير متوفرة حالياً" },
      ],
    });
    const priceOnly = readDraft({ price: "", warranty: "6", available: "true" }, CURRENT, ALL);
    expect(priceOnly).toMatchObject({ ok: true, values: { price: null }, previous: { price: 85000 }, changes: [{ from: "850 ر.س", to: "بلا سعر" }] });
    if (priceOnly.ok) expect(Object.keys(priceOnly.values)).toEqual(["price"]);
  });

  it("الحقل غير المعروض لا يُقرأ ولا يتغير (شغل اليد: السعر وحده)", () => {
    const result = readDraft({ price: "200", warranty: "abc", available: "false" }, { price: null, warranty_months: null, available: null }, { warranty: false, availability: false });
    expect(result).toEqual({ ok: true, values: { price: 20000 }, previous: { price: null }, changes: [{ field: "price", label: "السعر", from: "بلا سعر", to: "200 ر.س" }] });
  });

  it("الخطأ بجانب حقله", () => {
    expect(readDraft({ price: "850,5", warranty: "6", available: "" }, CURRENT, ALL)).toEqual({ ok: false, errors: { price: PRICE_MESSAGES.price } });
    expect(readDraft({ price: "1000000", warranty: "6", available: "" }, CURRENT, ALL)).toEqual({ ok: false, errors: { price: PRICE_MESSAGES.price_max } });
    expect(readDraft({ price: "850", warranty: "121", available: "" }, CURRENT, ALL)).toEqual({ ok: false, errors: { warranty: PRICE_MESSAGES.warranty } });
    expect(readDraft({ price: "x", warranty: "x", available: "" }, CURRENT, ALL)).toEqual({ ok: false, errors: { price: PRICE_MESSAGES.price, warranty: PRICE_MESSAGES.warranty } });
  });

  it("ملخص الإشعار: السعر الجديد، أو ما تغيّر غيره", () => {
    const withPrice = readDraft({ price: "900", warranty: "12", available: "true" }, CURRENT, ALL);
    expect(withPrice.ok && savedSummary(withPrice.changes)).toBe("900 ر.س");
    const other = readDraft({ price: "850", warranty: "12", available: "true" }, CURRENT, ALL);
    expect(other.ok && savedSummary(other.changes)).toBe("الضمان 12 شهراً");
  });
});
