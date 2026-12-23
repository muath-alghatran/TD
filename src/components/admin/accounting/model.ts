/**
 * حسابات المحاسبة المبسطة وتسمياتها (برومت v3.0 §5.8): دوال صافية تعمل في الخادم والمتصفح بأرقام
 * لاتينية، ويختبرها model.test.ts. المبالغ بالهللة أعداداً صحيحة.
 */
import { guardCsvFormula } from "@/lib/csv";
import type { InvoicesRow, PaymentsRow, ProfitReportRow } from "@/lib/db/types";
import { formatRiyadhClock, riyadhDate } from "@/lib/domain/working-hours";
import { formatSar } from "@/lib/money";

export const METHOD_LABEL: Readonly<Record<PaymentsRow["method"], string>> = {
  cash: "كاش في المركز",
  manual_link: "رابط دفع يدوي",
  moyasar: "ميسّر",
};

export const KIND_LABEL: Readonly<Record<PaymentsRow["kind"], string>> = { payment: "دفعة", refund: "استرداد" };

/** «1,250.50 ر.س» */
export function sar(halalas: number | null | undefined): string {
  return halalas == null ? "—" : `${formatSar(halalas)} ر.س`;
}

/** المبلغ بإشارته: الاسترداد سالب «-350 ر.س» */
export function signedAmount(row: Pick<PaymentsRow, "kind" | "amount">): number {
  return row.kind === "refund" ? -row.amount : row.amount;
}

/** نوع المستند كما صدر: الإشعار الدائن يأخذ نوع فاتورته الأصلية */
export function invoiceTitle(inv: Pick<InvoicesRow, "kind" | "type">): string {
  const base = inv.type === "simplified_tax" ? "فاتورة ضريبية مبسطة" : "فاتورة مبيعات";
  return inv.kind === "credit_note" ? `إشعار دائن ل${base}` : base;
}

/** رقم المستند: الفاتورة «1042»، والإشعار «د-17» (عدّادان مستقلان بلا فجوات) */
export function invoiceNumberText(inv: Pick<InvoicesRow, "kind" | "number">): string {
  return inv.kind === "credit_note" ? `د-${inv.number}` : String(inv.number);
}

/** الفرق بين المعدود والنظام: موجب زيادة، وسالب عجز */
export function cashDiff(counted: number, system: number): { diff: number; tone: "ok" | "over" | "short"; text: string } {
  const diff = counted - system;
  if (diff === 0) return { diff, tone: "ok", text: "مطابق" };
  return diff > 0 ? { diff, tone: "over", text: `زيادة ${sar(diff)}` } : { diff, tone: "short", text: `عجز ${sar(-diff)}` };
}

export interface ProfitSummary {
  orders: number;
  sales: number;
  purchase_cost: number;
  shipping_cost: number;
  profit: number;
  /** نسبة الربح من المبيعات (null إن لم تكن مبيعات) */
  margin_percent: number | null;
  /** طلبات فيها قطع بلا سعر شراء مسجّل: التقدير أعلى من الواقع */
  orders_missing_cost: number;
  items_missing_cost: number;
}

export function summarizeProfit(rows: readonly ProfitReportRow[]): ProfitSummary {
  let sales = 0;
  let purchase = 0;
  let shipping = 0;
  let missingOrders = 0;
  let missingItems = 0;
  for (const r of rows) {
    sales += r.sales;
    purchase += r.purchase_cost;
    shipping += r.shipping_cost;
    if (r.missing_cost > 0) {
      missingOrders += 1;
      missingItems += r.missing_cost;
    }
  }
  const profit = sales - purchase - shipping;
  return {
    orders: rows.length,
    sales,
    purchase_cost: purchase,
    shipping_cost: shipping,
    profit,
    margin_percent: sales > 0 ? Math.round((profit / sales) * 1000) / 10 : null,
    orders_missing_cost: missingOrders,
    items_missing_cost: missingItems,
  };
}

export interface ProfitDay {
  day: string;
  orders: number;
  sales: number;
  cost: number;
  profit: number;
}

/** الربح لكل يوم دفع، بترتيب التاريخ */
export function profitByDay(rows: readonly ProfitReportRow[]): ProfitDay[] {
  const map = new Map<string, ProfitDay>();
  for (const r of rows) {
    const d = map.get(r.paid_day) ?? { day: r.paid_day, orders: 0, sales: 0, cost: 0, profit: 0 };
    d.orders += 1;
    d.sales += r.sales;
    d.cost += r.purchase_cost + r.shipping_cost;
    d.profit = d.sales - d.cost;
    map.set(r.paid_day, d);
  }
  return [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/* ───────────── CSV ───────────── */

/** خلية CSV: تُقتبس، وما يبدأ بـ = + - @ يُسبق بفاصلة عليا حتى لا يُنفَّذ كمعادلة في Excel (العدد السالب يبقى رقماً) */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string") text = guardCsvFormula(text);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV بعلامة BOM ليفتحه Excel بالعربية صحيحاً */
export function toCsv(header: readonly string[], rows: readonly (readonly (string | number | null | undefined)[])[]): string {
  return `\uFEFF${[header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** المبلغ للتصدير: ريال بهللتين «350.00» بلا وحدة ولا فواصل آلاف */
export function csvAmount(halalas: number): string {
  return (halalas / 100).toFixed(2);
}

/** اللحظة في ملف التصدير بتوقيت المركز «2026-12-23 00:30»، كما تعرضها الشاشة لا كما تُحفظ (UTC) */
export function csvWhen(at: string): string {
  return `${riyadhDate(at)} ${formatRiyadhClock(at)}`;
}

export type PaymentCsvRow = Pick<PaymentsRow, "at" | "kind" | "method" | "amount" | "reference" | "reconciled_at" | "note"> & { request_code: string; actor_name: string | null };

/** ملف سجل المدفوعات: الاسترداد بالسالب، و«طوبق» لروابط الدفع اليدوية فقط */
export function paymentsCsv(rows: readonly PaymentCsvRow[]): string {
  return toCsv(
    ["الوقت", "الطلب", "النوع", "الطريقة", "المبلغ (ريال)", "المرجع", "الموظف", "طوبق", "ملاحظة"],
    rows.map((r) => [csvWhen(r.at), r.request_code, KIND_LABEL[r.kind], METHOD_LABEL[r.method], csvAmount(signedAmount(r)), r.reference, r.actor_name, r.reconciled_at ? "نعم" : r.method === "manual_link" ? "لا" : "", r.note]),
  );
}

/* ───────────── مجاميع سجل المدفوعات ───────────── */

export interface PaymentTotals {
  payments: number;
  refunds: number;
  net: number;
  by_method: Record<PaymentsRow["method"], number>;
  /** دفعات الرابط اليدوي غير المطابقة: عددها ومجموعها */
  unreconciled_count: number;
  unreconciled_total: number;
}

export function paymentTotals(rows: readonly Pick<PaymentsRow, "kind" | "method" | "amount" | "reconciled_at">[]): PaymentTotals {
  const t: PaymentTotals = { payments: 0, refunds: 0, net: 0, by_method: { cash: 0, manual_link: 0, moyasar: 0 }, unreconciled_count: 0, unreconciled_total: 0 };
  for (const r of rows) {
    const signed = signedAmount(r);
    if (r.kind === "payment") t.payments += r.amount;
    else t.refunds += r.amount;
    t.net += signed;
    t.by_method[r.method] += signed;
    if (r.kind === "payment" && r.method === "manual_link" && !r.reconciled_at) {
      t.unreconciled_count += 1;
      t.unreconciled_total += r.amount;
    }
  }
  return t;
}
