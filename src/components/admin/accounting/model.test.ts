import { describe, expect, it } from "vitest";
import type { ProfitReportRow } from "@/lib/db/types";
import { cashDiff, csvAmount, csvCell, csvWhen, invoiceNumberText, invoiceTitle, paymentsCsv, profitByDay, signedAmount, summarizeProfit, toCsv, type PaymentCsvRow } from "./model";

const row = (o: Partial<ProfitReportRow>): ProfitReportRow => ({ request_id: "r", code: "TD-1", paid_day: "2026-12-20", sales: 0, purchase_cost: 0, shipping_cost: 0, missing_cost: 0, ...o });

describe("نوع المستند ورقمه", () => {
  it("الإشعار الدائن بنوع أصله وبعدّاده", () => {
    expect(invoiceTitle({ kind: "invoice", type: "simplified_tax" })).toBe("فاتورة ضريبية مبسطة");
    expect(invoiceTitle({ kind: "invoice", type: "sales" })).toBe("فاتورة مبيعات");
    expect(invoiceTitle({ kind: "credit_note", type: "simplified_tax" })).toBe("إشعار دائن لفاتورة ضريبية مبسطة");
    expect(invoiceNumberText({ kind: "credit_note", number: 17 })).toBe("د-17");
    expect(invoiceNumberText({ kind: "invoice", number: 1042 })).toBe("1042");
  });
});

describe("فرق الكاش", () => {
  it("مطابق وزيادة وعجز", () => {
    expect(cashDiff(1000, 1000).tone).toBe("ok");
    expect(cashDiff(1500, 1000)).toMatchObject({ diff: 500, tone: "over" });
    expect(cashDiff(500, 1000)).toMatchObject({ diff: -500, tone: "short" });
  });
  it("الاسترداد سالب", () => {
    expect(signedAmount({ kind: "refund", amount: 300 })).toBe(-300);
    expect(signedAmount({ kind: "payment", amount: 300 })).toBe(300);
  });
});

describe("الربح", () => {
  const rows = [
    row({ sales: 100000, purchase_cost: 60000, shipping_cost: 5000 }),
    row({ request_id: "b", sales: 50000, purchase_cost: 0, missing_cost: 2, paid_day: "2026-12-21" }),
  ];
  it("يجمع ويعدّ الناقص", () => {
    expect(summarizeProfit(rows)).toMatchObject({ orders: 2, sales: 150000, purchase_cost: 60000, shipping_cost: 5000, profit: 85000, margin_percent: 56.7, orders_missing_cost: 1, items_missing_cost: 2 });
    expect(summarizeProfit([]).margin_percent).toBeNull();
  });
  it("لكل يوم", () => {
    expect(profitByDay(rows).map((d) => [d.day, d.profit])).toEqual([["2026-12-20", 35000], ["2026-12-21", 50000]]);
  });
});

describe("CSV", () => {
  it("يقتبس ويحمي من المعادلات", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("-SUM(A1)")).toBe("'-SUM(A1)");
    // المبلغ السالب (استرداد) رقم لا نص، وإلا خرج من جمع العمود في Excel
    expect(csvCell(csvAmount(-12050))).toBe("-120.50");
    expect(csvCell(null)).toBe("");
    expect(csvAmount(35050)).toBe("350.50");
    expect(toCsv(["أ", "ب"], [[1, "x"]]).startsWith("\uFEFFأ,ب\r\n1,x")).toBe(true);
  });
});

import { paymentTotals } from "./model";

describe("ملف سجل المدفوعات", () => {
  const payment = (o: Partial<PaymentCsvRow>): PaymentCsvRow => ({ at: "2026-12-23T08:00:00+00:00", kind: "payment", method: "cash", amount: 35000, reference: null, reconciled_at: null, note: null, request_code: "TD-00007", actor_name: "مشرف", ...o });

  it("الوقت بتوقيت المركز كما تعرضه الشاشة، لا كما يُحفظ", () => {
    // 21:30 UTC يوم 22 = 00:30 الرياض يوم 23، و21:30 UTC آخر الشهر = أول الشهر التالي في الرياض
    expect(csvWhen("2026-12-22T21:30:00+00:00")).toBe("2026-12-23 00:30");
    expect(csvWhen("2026-11-30T21:30:00Z")).toBe("2026-12-01 00:30");
    expect(csvWhen("2026-12-23T11:02:00+03:00")).toBe("2026-12-23 11:02");
  });

  it("الأعمدة: الاسترداد بالسالب، و«طوبق» لرابط الدفع اليدوي فقط", () => {
    const lines = paymentsCsv([
      payment({ at: "2026-12-22T21:30:00+00:00" }),
      payment({ kind: "refund", method: "manual_link", amount: 12050, reference: "REF-9", note: "عدول" }),
      payment({ method: "manual_link", reconciled_at: "2026-12-23T09:00:00+00:00" }),
    ]).replace(/^\uFEFF/, "").trimEnd().split("\r\n");
    expect(lines[0]).toBe("الوقت,الطلب,النوع,الطريقة,المبلغ (ريال),المرجع,الموظف,طوبق,ملاحظة");
    expect(lines[1]).toBe("2026-12-23 00:30,TD-00007,دفعة,كاش في المركز,350.00,,مشرف,,");
    expect(lines[2]).toBe("2026-12-23 11:00,TD-00007,استرداد,رابط دفع يدوي,-120.50,REF-9,مشرف,لا,عدول");
    expect(lines[3]).toBe("2026-12-23 11:00,TD-00007,دفعة,رابط دفع يدوي,350.00,,مشرف,نعم,");
  });
});

describe("مجاميع المدفوعات", () => {
  it("الصافي والطرق وغير المطابق", () => {
    const t = paymentTotals([
      { kind: "payment", method: "cash", amount: 1000, reconciled_at: null },
      { kind: "payment", method: "manual_link", amount: 500, reconciled_at: null },
      { kind: "payment", method: "manual_link", amount: 200, reconciled_at: "2026-12-22T00:00:00Z" },
      { kind: "refund", method: "cash", amount: 300, reconciled_at: null },
    ]);
    expect(t).toMatchObject({ payments: 1700, refunds: 300, net: 1400, unreconciled_count: 1, unreconciled_total: 500 });
    expect(t.by_method).toEqual({ cash: 700, manual_link: 700, moyasar: 0 });
  });
});
