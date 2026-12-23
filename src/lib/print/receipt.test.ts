import { describe, expect, it } from "vitest";
import { receiptLines, riyadhStamp, type ReceiptInvoice } from "./receipt";

const base: ReceiptInvoice = {
  number: 12,
  kind: "invoice",
  type: "sales",
  is_trial: true,
  issued_at: "2026-12-22T12:30:00Z",
  lines: [{ item_type: "part", label: "سلف", grade_name: "وكالة", quantity: 2, unit_price: 50000, total: 100000, warranty_months: 12 }],
  subtotal: 100000,
  vat_amount: 0,
  total: 100000,
  seller: { name: "مركز", unified_number: "7050743280", address: null, vat_number: null },
  buyer: { name: "عميل", phone: "•••••••567" },
  qr_payload: null,
  request_code: "TD-00042",
  original_number: null,
};

describe("تخطيط الإيصال", () => {
  it("التوقيت بالرياض بأرقام لاتينية", () => {
    expect(riyadhStamp(base.issued_at)).toBe("2026-12-22 15:30");
  });
  it("مبيعات: بلا ضريبة ولا رقم ضريبي، والـQR رابط الصفحة، وعلامة التجربة", () => {
    const lines = receiptLines(base, "https://x.test/invoice/abc");
    const texts = lines.flatMap((l) => (l.kind === "text" ? [l.text] : l.kind === "pair" ? [l.label] : []));
    expect(texts).toContain("فاتورة مبيعات");
    expect(texts.some((t) => t.includes("تجربة"))).toBe(true);
    expect(texts.some((t) => t.includes("الرقم الضريبي") || t.includes("ضريبة القيمة"))).toBe(false);
    expect(lines.find((l) => l.kind === "qr")).toEqual({ kind: "qr", value: "https://x.test/invoice/abc" });
    expect(lines.some((l) => l.kind === "text" && l.text.includes("ضمان"))).toBe(true);
  });
  it("مبسطة: الضريبة ورمز هيئة الزكاة، والإشعار الدائن بنوع أصله ورقم الفاتورة", () => {
    const inv: ReceiptInvoice = { ...base, kind: "credit_note", type: "simplified_tax", is_trial: false, vat_amount: 13043, qr_payload: "AQ==", seller: { ...base.seller, vat_number: "300000000000003", address: "حائل" }, original_number: 7 };
    const lines = receiptLines(inv, "https://x.test/invoice/abc");
    expect(lines.find((l) => l.kind === "qr")).toEqual({ kind: "qr", value: "AQ==" });
    expect(lines.some((l) => l.kind === "text" && l.text === "إشعار دائن لفاتورة ضريبية مبسطة")).toBe(true);
    expect(lines.some((l) => l.kind === "pair" && l.label === "ضريبة القيمة المضافة")).toBe(true);
    expect(lines.some((l) => l.kind === "pair" && l.label === "للفاتورة رقم" && l.value === "7")).toBe(true);
  });
});
