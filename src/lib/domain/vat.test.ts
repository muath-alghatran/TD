import { describe, expect, it } from "vitest";
import {
  creditNoteType,
  decodeZatcaQrTlv,
  DEFAULT_VAT_SETTINGS,
  effectiveVatMode,
  formatZatcaAmount,
  invoiceAmounts,
  invoiceBuyer,
  invoiceQrPayload,
  invoiceSeller,
  invoiceType,
  isValidVatNumber,
  vatFromInclusive,
  vatSettingsProblems,
  zatcaQrTlv,
  zatcaTimestamp,
  type VatSettings,
} from "./vat";

const REGISTERED: VatSettings = { mode: "registered", vat_number: "310122393500003", deregistration_effective_date: null };

describe("الوضعان وتاريخ السريان (القرار 14)", () => {
  it("التجربة «غير مسجّل» ← فاتورة مبيعات", () => {
    expect(effectiveVatMode("2026-12-16T10:00:00Z", DEFAULT_VAT_SETTINGS)).toBe("unregistered");
    expect(invoiceType("2026-12-16T10:00:00Z", DEFAULT_VAT_SETTINGS)).toBe("sales");
    expect(invoiceType("2026-12-16T10:00:00Z", null)).toBe("sales");
  });

  it("«مسجّل» ← فاتورة ضريبية مبسطة حتى تاريخ السريان، ثم مبيعات تلقائياً", () => {
    const vat: VatSettings = { ...REGISTERED, deregistration_effective_date: "2027-02-01" };
    // منتصف ليل 1 فبراير بتوقيت الرياض = 21:00Z من 31 يناير
    expect(invoiceType("2027-01-31T20:59:59Z", vat)).toBe("simplified_tax");
    expect(invoiceType("2027-01-31T21:00:00Z", vat)).toBe("sales");
    expect(invoiceType("2027-03-01T10:00:00Z", vat)).toBe("sales");
  });

  it("بلا تاريخ سريان يبقى «مسجّل»", () => {
    expect(invoiceType("2030-01-01T00:00:00Z", REGISTERED)).toBe("simplified_tax");
  });

  it("الإشعار الدائن يأخذ نوع فاتورته الأصلية ولو تغيّر الإعداد", () => {
    expect(creditNoteType("simplified_tax")).toBe("simplified_tax");
    expect(creditNoteType("sales")).toBe("sales");
  });
});

describe("الضريبة من داخل السعر (15/115) بتقريب للهللة", () => {
  it("قيم معروفة", () => {
    expect(vatFromInclusive(11500)).toBe(1500); // 115 ريال ← 15
    expect(vatFromInclusive(115000)).toBe(15000);
    expect(vatFromInclusive(100)).toBe(13); // 13.04
    expect(vatFromInclusive(1000)).toBe(130); // 130.43
    expect(vatFromInclusive(4500)).toBe(587); // 586.96
    expect(vatFromInclusive(0)).toBe(0);
    expect(vatFromInclusive(-11500)).toBe(-1500);
  });

  it("تطابق التقريب للأقرب على نطاق واسع، والسعر نفسه لا يتغير", () => {
    for (let a = 1; a <= 50_000; a += 7) {
      const exact = (a * 15) / 115;
      expect(vatFromInclusive(a)).toBe(Math.round(exact));
    }
  });

  it("نسبة أخرى", () => {
    expect(vatFromInclusive(10500, 0.05)).toBe(500);
  });
});

describe("مبالغ الفاتورة من بنود الطلب", () => {
  const input = { lines: [{ unit_price: 45000, quantity: 2 }, { unit_price: 12000, quantity: 1 }], shipping_fee: 3500, discount_amount: 1000 };

  it("فاتورة مبيعات: بلا ضريبة والإجمالي نفسه", () => {
    expect(invoiceAmounts(input, "sales")).toEqual({ items_total: 102000, shipping_fee: 3500, discount: 1000, total: 104500, vat_amount: 0, net_total: 104500 });
  });

  it("ضريبية مبسطة: الإجمالي نفسه والضريبة من داخله", () => {
    const r = invoiceAmounts(input, "simplified_tax");
    expect(r.total).toBe(104500);
    expect(r.vat_amount).toBe(13630); // 104500 × 15/115 = 13630.43
    expect(r.net_total).toBe(90870);
  });

  it("الخصم لا يتجاوز المجموع، والبند بلا سعر يُرفض", () => {
    expect(invoiceAmounts({ lines: [{ unit_price: 1000, quantity: 1 }], discount_amount: 5000 }, "sales").total).toBe(0);
    expect(() => invoiceAmounts({ lines: [{ unit_price: null, quantity: 1 }] }, "sales")).toThrow(RangeError);
  });
});

describe("البائع والمشتري في الفاتورة", () => {
  const center = { legal_name: "مركز ترست درايف لصيانة السيارات", unified_number: "7050743280", invoice_address: null };

  it("الرقم الضريبي في الضريبية المبسطة فقط", () => {
    expect(invoiceSeller(center, "simplified_tax", REGISTERED)).toEqual({
      name: center.legal_name,
      unified_number: "7050743280",
      address: null,
      vat_number: "310122393500003",
    });
    expect(invoiceSeller(center, "sales", REGISTERED).vat_number).toBeNull();
  });

  it("جوال المشتري مخفي جزئياً", () => {
    expect(invoiceBuyer(" محمد ", "0551234567")).toEqual({ name: "محمد", phone: "•••••••567" });
    expect(invoiceBuyer(null, null)).toEqual({ name: null, phone: null });
  });
});

describe("الرقم الضريبي والإعداد", () => {
  it("15 رقماً يبدأ وينتهي بـ3", () => {
    expect(isValidVatNumber("310122393500003")).toBe(true);
    expect(isValidVatNumber("210122393500003")).toBe(false);
    expect(isValidVatNumber("31012239350000")).toBe(false);
    expect(isValidVatNumber(null)).toBe(false);
  });

  it("مشاكل الإعداد", () => {
    expect(vatSettingsProblems(REGISTERED)).toEqual([]);
    expect(vatSettingsProblems({ ...REGISTERED, vat_number: null })).toEqual(["missing_vat_number"]);
    expect(vatSettingsProblems({ ...REGISTERED, vat_number: "123" })).toEqual(["invalid_vat_number"]);
    expect(vatSettingsProblems({ ...DEFAULT_VAT_SETTINGS, deregistration_effective_date: "2027-02-30" })).toEqual(["invalid_effective_date"]);
  });
});

describe("رمز QR لهيئة الزكاة: TLV بخمسة حقول ثم Base64", () => {
  it("المبالغ والوقت بصيغة الهيئة", () => {
    expect(formatZatcaAmount(100000)).toBe("1000.00");
    expect(formatZatcaAmount(15005)).toBe("150.05");
    expect(formatZatcaAmount(7)).toBe("0.07");
    expect(zatcaTimestamp("2022-04-25T18:30:00+03:00")).toBe("2022-04-25T15:30:00Z");
  });

  it("قيمة محسوبة بايتاً بايتاً", () => {
    const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
    const field = (tag: number, s: string) => [tag, s.length, ...ascii(s)];
    const bytes = [
      ...field(1, "Bobs Records"),
      ...field(2, "310122393500003"),
      ...field(3, "2022-04-25T15:30:00Z"),
      ...field(4, "1000.00"),
      ...field(5, "150.00"),
    ];
    // Base64 مستقل عن تنفيذ الملف: من البايتات بترميز يدوي عبر btoa
    const expected = btoa(String.fromCharCode(...bytes));
    const payload = zatcaQrTlv({ seller: "Bobs Records", vatNumber: "310122393500003", at: "2022-04-25T15:30:00Z", total: 100000, vat: 15000 });
    expect(payload).toBe(expected);
    // المثال المنشور في وثائق الهيئة لنفس الحقول
    expect(payload).toBe("AQxCb2JzIFJlY29yZHMCDzMxMDEyMjM5MzUwMDAwMwMUMjAyMi0wNC0yNVQxNTozMDowMFoEBzEwMDAuMDAFBjE1MC4wMA==");
  });

  it("الاسم العربي بطوله بالبايت (UTF-8) لا بالحروف", () => {
    const payload = zatcaQrTlv({
      seller: "مركز ترست درايف لصيانة السيارات",
      vatNumber: "300000000000003",
      at: "2026-12-16T15:30:00+03:00",
      total: 115000,
      vat: 15000,
    });
    expect(payload).toBe(
      "ATrZhdix2YPYsiDYqtix2LPYqiDYr9ix2KfZitmBINmE2LXZitin2YbYqSDYp9mE2LPZitin2LHYp9iqAg8zMDAwMDAwMDAwMDAwMDMDFDIwMjYtMTItMTZUMTI6MzA6MDBaBAcxMTUwLjAwBQYxNTAuMDA=",
    );
    expect(decodeZatcaQrTlv(payload)).toEqual([
      { tag: 1, value: "مركز ترست درايف لصيانة السيارات" },
      { tag: 2, value: "300000000000003" },
      { tag: 3, value: "2026-12-16T12:30:00Z" },
      { tag: 4, value: "1150.00" },
      { tag: 5, value: "150.00" },
    ]);
  });

  it("الحقل الفارغ أو الأطول من 255 بايتاً يُرفض", () => {
    expect(() => zatcaQrTlv({ seller: "", vatNumber: "300000000000003", at: 0, total: 1, vat: 0 })).toThrow(RangeError);
    expect(() => zatcaQrTlv({ seller: "س".repeat(200), vatNumber: "300000000000003", at: 0, total: 1, vat: 0 })).toThrow(RangeError);
  });

  it("الفاتورة الضريبية المبسطة فقط لها حمولة QR", () => {
    const base = { seller_name: "مركز", vat_number: "300000000000003", issued_at: "2026-12-16T12:30:00Z", total: 11500, vat_amount: 1500 };
    expect(invoiceQrPayload({ ...base, type: "simplified_tax" })).not.toBeNull();
    expect(invoiceQrPayload({ ...base, type: "sales" })).toBeNull();
    expect(invoiceQrPayload({ ...base, type: "simplified_tax", vat_number: null })).toBeNull();
  });

  it("فك Base64 غير الصالح يُرفض", () => {
    expect(() => decodeZatcaQrTlv("@@@")).toThrow(RangeError);
    expect(() => decodeZatcaQrTlv("AQ==")).toThrow(RangeError);
  });
});
