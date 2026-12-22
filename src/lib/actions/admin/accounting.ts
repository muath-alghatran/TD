"use server";
/**
 * Server Actions المحاسبة المبسطة (برومت v3.0 §5.8): الترتيب في كل نداء (خطة v3.0 §8): تحقق zod، ثم
 * الجلسة والصلاحية في الخادم (requireStaff/requireLeader بـ onFail: "throw")، ثم دالة القاعدة التي تتحقق
 * بنفسها مرة ثانية (has_permission وis_leader). إغلاق الكاش: المشرف يرسل، والقائد يعتمد. الإشعار الدائن
 * بصلاحية الاسترداد، وإبطال رابط الفاتورة لمن يملك confirm_payment أو approve. لا شيء هنا يمس محتوى
 * الموقع المخزّن (الفاتورة العامة تُقرأ بالرمز بلا تخزين)، فلا revalidateContent. الأخطاء نصوص عربية.
 */
import { unstable_rethrow } from "next/navigation";
import type { ZodError } from "zod";
import { loadPayments, loadProfit } from "@/lib/db/admin/accounting";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { requireLeader, requireStaff } from "@/lib/db/session";
import type { PaymentsFilters } from "@/lib/validation/admin/accounting";
import {
  approveClosingSchema,
  creditNoteSchema,
  firstAccountingIssue,
  rangeSchema,
  reconcileSchema,
  revokeTokenSchema,
  submitClosingSchema,
} from "@/lib/validation/admin/accounting";
import { csvAmount, KIND_LABEL, METHOD_LABEL, toCsv } from "@/components/admin/accounting/model";

export type AccountingResult<T extends object = Record<never, never>> = ({ ok: true } & T) | { ok: false; error: string; code: string; field?: string | null };

function invalid(error: ZodError): AccountingResult<never> & { ok: false } {
  const issue = firstAccountingIssue(error);
  return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
}

function failure(scope: string, error: unknown): { ok: false; error: string; code: string } {
  unstable_rethrow(error);
  const e = toDbError(error);
  if (!["42501", "22023", "23505", "PT401", "PT404", "P0001"].includes(e.code)) console.error(`[admin:accounting] ${scope}`, e.code, String(e.dbMessage));
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

/** المشرف (أو القائد) يرسل المعدود مقابل ما يحسبه النظام لكاشه في اليوم */
export async function submitCashClosingAction(input: unknown): Promise<AccountingResult<{ system: number; counted: number; closing_id: string }>> {
  const parsed = submitClosingSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff(undefined, { onFail: "throw" });
    const row = await db.rpc("cash_closing_submit", { p_day: parsed.data.day, p_counted: parsed.data.counted, p_note: parsed.data.note ?? null });
    return { ok: true, system: row.system, counted: row.counted, closing_id: row.id };
  } catch (error) {
    return failure("cash_closing_submit", error);
  }
}

/** القائد يعتمد الإغلاق (يثبّت النظام لحظتها) */
export async function approveCashClosingAction(input: unknown): Promise<AccountingResult<{ system: number }>> {
  const parsed = approveClosingSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const row = await db.rpc("cash_closing_approve", { p_closing: parsed.data.closing_id });
    return { ok: true, system: row.system };
  } catch (error) {
    return failure("cash_closing_approve", error);
  }
}

/** علامة «طوبق» لمرجع رابط يدوي (القائد) أو إزالتها */
export async function reconcilePaymentAction(input: unknown): Promise<AccountingResult<{ matched: boolean }>> {
  const parsed = reconcileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const row = await db.rpc("payment_reconcile", { p_payment: parsed.data.payment_id, p_matched: parsed.data.matched });
    return { ok: true, matched: row.reconciled_at !== null };
  } catch (error) {
    return failure("payment_reconcile", error);
  }
}

/** إلغاء فاتورة بإشعار دائن (بصلاحية الاسترداد) بسبب مكتوب */
export async function issueCreditNoteAction(input: unknown): Promise<AccountingResult<{ credit_note_id: string; number: number }>> {
  const parsed = creditNoteSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("refund", { onFail: "throw" });
    const row = await db.rpc("issue_credit_note", { p_invoice: parsed.data.invoice_id, p_reason: parsed.data.reason });
    return { ok: true, credit_note_id: row.id, number: Number(row.number) };
  } catch (error) {
    return failure("issue_credit_note", error);
  }
}

/** إبطال رابط الفاتورة العام وإصدار رابط جديد لها */
export async function revokeInvoiceTokenAction(input: unknown): Promise<AccountingResult<{ token: string }>> {
  const parsed = revokeTokenSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db, staff } = await requireStaff(undefined, { onFail: "throw" });
    if (!staff.permissions.includes("confirm_payment") && !staff.permissions.includes("approve")) return failure("revoke_invoice_token", new Error("forbidden"));
    const row = await db.rpc("revoke_invoice_token", { p_invoice: parsed.data.invoice_id });
    return { ok: true, token: row.token };
  } catch (error) {
    return failure("revoke_invoice_token", error);
  }
}

export type CsvResult = AccountingResult<{ filename: string; csv: string; rows: number }>;

/** تصدير سجل المدفوعات بالفلاتر نفسها (reports أو confirm_payment أو القائد) */
export async function exportPaymentsCsvAction(filters: PaymentsFilters): Promise<CsvResult> {
  try {
    const { db, staff } = await requireStaff(undefined, { onFail: "throw" });
    if (staff.role !== "leader" && !staff.permissions.includes("reports") && !staff.permissions.includes("confirm_payment")) return failure("export_payments", new Error("forbidden"));
    const { rows } = await loadPayments(db, filters);
    const csv = toCsv(
      ["الوقت", "الطلب", "النوع", "الطريقة", "المبلغ (ريال)", "المرجع", "الموظف", "طوبق", "ملاحظة"],
      rows.map((r) => [r.at, r.request_code, KIND_LABEL[r.kind], METHOD_LABEL[r.method], csvAmount(r.kind === "refund" ? -r.amount : r.amount), r.reference, r.actor_name, r.reconciled_at ? "نعم" : r.method === "manual_link" ? "لا" : "", r.note]),
    );
    return { ok: true, filename: `payments-${filters.from}_${filters.to}.csv`, csv, rows: rows.length };
  } catch (error) {
    return failure("export_payments", error);
  }
}

/** تصدير الربح التقديري (القائد وحده) */
export async function exportProfitCsvAction(input: unknown): Promise<CsvResult> {
  const parsed = rangeSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const report = await loadProfit(db, parsed.data.from, parsed.data.to);
    const csv = toCsv(
      ["يوم الدفع", "الطلب", "المبيعات", "تكلفة الشراء", "تكلفة الشحن", "الربح التقديري", "بنود بلا تكلفة"],
      report.rows.map((r) => [r.paid_day, r.code, csvAmount(r.sales), csvAmount(r.purchase_cost), csvAmount(r.shipping_cost), csvAmount(r.sales - r.purchase_cost - r.shipping_cost), r.missing_cost]),
    );
    return { ok: true, filename: `profit-${parsed.data.from}_${parsed.data.to}.csv`, csv, rows: report.rows.length };
  } catch (error) {
    return failure("export_profit", error);
  }
}
