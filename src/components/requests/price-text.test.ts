import { describe, expect, it } from "vitest";
import type { PublicPrice } from "@/lib/db/prices/resolve";
import { laborLines, laborLineText, laborPriceLine, laborSummary, priceOrPending, sarText, vatNote } from "./price-text";

const ROWS: PublicPrice[] = [
  { item_type: "labor", item_ref: "alignment", grade: null, generation_id: null, price: 15000, warranty_months: null, available: true },
  { item_type: "labor", item_ref: "alignment", grade: null, generation_id: "toyota-land-cruiser-j200", price: 22000, warranty_months: null, available: true },
  { item_type: "labor", item_ref: "battery", grade: null, generation_id: "toyota-land-cruiser-j200", price: 5000, warranty_months: null, available: true },
  // صف بلا سعر لا يغلب العام
  { item_type: "labor", item_ref: "alignment", grade: null, generation_id: "toyota-camry-xv70", price: null, warranty_months: null, available: null },
];

describe("صياغة المبالغ", () => {
  it("بالريال بأرقام لاتينية، والناقص «السعر بعد التأكيد»", () => {
    expect(sarText(15000)).toBe("150 ر.س");
    expect(sarText(125050)).toBe("1,250.50 ر.س");
    expect(priceOrPending(95000)).toBe("950 ر.س");
    expect(priceOrPending(null)).toBe("السعر بعد التأكيد");
  });

  it("«شامل الضريبة» في وضع «مسجّل» فقط، وتسقط من تاريخ سريان الإلغاء", () => {
    expect(vatNote({ mode: "unregistered", vat_number: null, deregistration_effective_date: null }, "2026-12-16T10:00")).toBeNull();
    const registered = { mode: "registered" as const, vat_number: "300000000000003", deregistration_effective_date: "2027-01-01" };
    expect(vatNote(registered, "2026-12-31T23:59")).toBe("شامل الضريبة");
    expect(vatNote(registered, "2027-01-01T00:00")).toBeNull();
    expect(vatNote(null, "2026-12-16T10:00")).toBeNull();
  });
});

describe("شغل اليد في الحجز", () => {
  const services = [
    { service_slug: "alignment", label: "ميزان أذرعة بالكمبيوتر" },
    { service_slug: "battery", label: "بطارية" },
    { service_slug: null, label: "أخرى" },
  ];

  it("سعر الجيل المخصص ثم العام ثم بلا سعر، و«أخرى» بعد الفحص", () => {
    const j200 = laborLines(services, ROWS, "toyota-land-cruiser-j200");
    expect(j200.map((l) => l.price)).toEqual([22000, 5000, null]);
    expect(j200.map(laborLineText)).toEqual(["220 ر.س", "50 ر.س", "بعد الفحص"]);
    const camry = laborLines(services, ROWS, "toyota-camry-xv70");
    expect(camry.map((l) => l.price)).toEqual([15000, null, null]);
    expect(laborLineText(camry[1])).toBe("السعر بعد التأكيد");
    expect(laborLines(services, ROWS, null).map((l) => l.price)).toEqual([15000, null, null]);
  });

  it("صف الملخص: قبل الخدمة وقبل السيارة، ثم المجموع أو جزؤه أو «السعر بعد التأكيد»", () => {
    expect(laborSummary([], true)).toEqual({ state: "empty", text: "—", total: null });
    const lines = laborLines(services.slice(0, 1), ROWS, null);
    expect(laborSummary(lines, false)).toEqual({ state: "choose_vehicle", text: "اختر سيارتك لعرض السعر", total: null });
    expect(laborSummary(lines, true)).toEqual({ state: "priced", text: "150 ر.س", total: 15000 });
    expect(laborSummary(laborLines(services.slice(0, 2), ROWS, "toyota-land-cruiser-j200"), true)).toEqual({ state: "priced", text: "270 ر.س", total: 27000 });
    expect(laborSummary(laborLines(services, ROWS, null), true)).toEqual({ state: "partial", text: "150 ر.س، والباقي بعد التأكيد", total: 15000 });
    expect(laborSummary(laborLines(services.slice(1), ROWS, null), true)).toEqual({ state: "pending", text: "السعر بعد التأكيد", total: null });
  });

  it("سطر السعر تحت عنوان «الخدمة»: بلا أسعار كما كان، ثم السيارة، ثم الخدمة، ثم شغل اليد", () => {
    const empty = laborSummary([], true);
    expect(laborPriceLine(empty, { hasPrices: false, hasVehicle: false })).toBe("السعر بعد التأكيد");
    expect(laborPriceLine(empty, { hasPrices: true, hasVehicle: false })).toBe("اختر سيارتك لعرض السعر");
    expect(laborPriceLine(empty, { hasPrices: true, hasVehicle: true })).toBe("اختر الخدمة ويظهر سعر شغل اليد لسيارتك");
    const priced = laborSummary(laborLines(services.slice(0, 1), ROWS, null), true);
    expect(laborPriceLine(priced, { hasPrices: true, hasVehicle: true })).toBe("شغل اليد: 150 ر.س");
    const partial = laborSummary(laborLines(services, ROWS, null), true);
    expect(laborPriceLine(partial, { hasPrices: true, hasVehicle: true })).toBe("شغل اليد: 150 ر.س، والباقي بعد التأكيد");
  });
});
