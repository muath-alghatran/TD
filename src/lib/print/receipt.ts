/**
 * الإيصال الحراري (برومت v3.0 §5.8): تخطيط صافٍ للأسطر من الفاتورة (يختبره receipt.test.ts)، ورسمه على
 * canvas في المتصفح بالعربي المشكَّل، ثم تحويله إلى بتات ESC/POS (escpos.ts). الجوال يصل مخفياً جزئياً
 * كما في الفاتورة، وعنوان التسليم لا يدخل. الأرقام لاتينية.
 */
import { monthsWord } from "@/lib/format";
import { formatSar } from "@/lib/money";
import type { InvoiceLine, InvoiceSeller, InvoiceBuyer } from "@/lib/db/types";

/** ما يلزم الإيصال من الفاتورة: يطابق TokenInvoice */
export interface ReceiptInvoice {
  number: number;
  kind: "invoice" | "credit_note";
  type: "simplified_tax" | "sales";
  is_trial: boolean;
  issued_at: string;
  lines: InvoiceLine[];
  subtotal: number;
  vat_amount: number;
  total: number;
  seller: InvoiceSeller;
  buyer: InvoiceBuyer;
  qr_payload: string | null;
  request_code: string;
  original_number: number | null;
}

export type ReceiptLine =
  | { kind: "text"; text: string; align: "start" | "center"; size: "sm" | "md" | "lg"; bold?: boolean }
  | { kind: "pair"; label: string; value: string; bold?: boolean }
  | { kind: "rule" }
  | { kind: "gap"; dots: number }
  | { kind: "qr"; value: string };

export const RECEIPT_WIDTHS = { "80": 576, "58": 384 } as const;
export type ReceiptPaper = keyof typeof RECEIPT_WIDTHS;

function receiptTitle(inv: Pick<ReceiptInvoice, "kind" | "type">): string {
  const base = inv.type === "simplified_tax" ? "فاتورة ضريبية مبسطة" : "فاتورة مبيعات";
  return inv.kind === "credit_note" ? `إشعار دائن ل${base}` : base;
}

/** «2026-12-22 15:30» بتوقيت الرياض */
export function riyadhStamp(iso: string): string {
  return new Date(new Date(iso).getTime() + 3 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
}

export function receiptLines(inv: ReceiptInvoice, pageUrl: string): ReceiptLine[] {
  const out: ReceiptLine[] = [];
  const text = (t: string, o: Partial<Extract<ReceiptLine, { kind: "text" }>> = {}) => out.push({ kind: "text", text: t, align: "center", size: "md", ...o });
  text(inv.seller.name, { size: "lg", bold: true });
  text(`الرقم الوطني الموحد ${inv.seller.unified_number}`, { size: "sm" });
  if (inv.seller.vat_number) text(`الرقم الضريبي ${inv.seller.vat_number}`, { size: "sm" });
  if (inv.seller.address) text(inv.seller.address, { size: "sm" });
  out.push({ kind: "rule" });
  text(receiptTitle(inv), { bold: true });
  if (inv.is_trial) text("تجربة: ليست فاتورة حقيقية", { size: "sm", bold: true });
  out.push({ kind: "pair", label: inv.kind === "credit_note" ? "رقم الإشعار" : "رقم الفاتورة", value: String(inv.number) });
  if (inv.kind === "credit_note" && inv.original_number !== null) out.push({ kind: "pair", label: "للفاتورة رقم", value: String(inv.original_number) });
  out.push({ kind: "pair", label: "الطلب", value: inv.request_code });
  out.push({ kind: "pair", label: "التاريخ", value: riyadhStamp(inv.issued_at) });
  if (inv.buyer.name) out.push({ kind: "pair", label: "العميل", value: inv.buyer.name });
  if (inv.buyer.phone) out.push({ kind: "pair", label: "الجوال", value: inv.buyer.phone });
  out.push({ kind: "rule" });
  for (const line of inv.lines) {
    text(line.label, { align: "start", bold: true });
    const meta = [line.grade_name ? `جودة ${line.grade_name}` : null, line.brand, line.part_number, line.warranty_months ? `ضمان ${monthsWord(line.warranty_months)}` : null].filter(Boolean).join(" · ");
    if (meta) text(meta, { align: "start", size: "sm" });
    out.push({ kind: "pair", label: `${line.quantity} × ${formatSar(line.unit_price)}`, value: `${formatSar(line.total)} ر.س` });
  }
  out.push({ kind: "rule" });
  if (inv.type === "simplified_tax" || inv.vat_amount > 0) {
    out.push({ kind: "pair", label: "المجموع قبل الضريبة", value: `${formatSar(inv.subtotal)} ر.س` });
    out.push({ kind: "pair", label: "ضريبة القيمة المضافة", value: `${formatSar(inv.vat_amount)} ر.س` });
  }
  out.push({ kind: "pair", label: "الإجمالي", value: `${formatSar(inv.total)} ر.س`, bold: true });
  out.push({ kind: "gap", dots: 16 });
  out.push({ kind: "qr", value: inv.type === "simplified_tax" && inv.qr_payload ? inv.qr_payload : pageUrl });
  text(inv.type === "simplified_tax" && inv.qr_payload ? "رمز الفاتورة الضريبية المبسطة" : "امسح الرمز تفتح الفاتورة", { size: "sm" });
  out.push({ kind: "gap", dots: 24 });
  return out;
}
