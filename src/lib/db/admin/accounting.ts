import "server-only";
/**
 * قراءات المحاسبة المبسطة (برومت v3.0 §5.8) بجلسة الموظف عبر المنفّذ: سجل المدفوعات والمستردات، وإغلاق
 * الكاش اليومي، والفواتير، والربح التقديري. RLS تسمح لكل موظف بقراءة المدفوعات والفواتير، فالتقييد بمن
 * يرى الصفحة في الصفحة وServer Actions (requireStaff)، وتقرير الربح دالة قاعدة للقائد وحده. التجميعات
 * الصافية في src/components/admin/accounting/model.ts.
 */
import { riyadhDate, riyadhDayStart, addCalendarDays } from "@/lib/domain/working-hours";
import type { PaymentsFilters } from "@/lib/validation/admin/accounting";
import { eq, gte, inList, isNull, lt, type Executor, type Filter } from "../exec/types";
import type { CashClosingsRow, InvoicesRow, PaymentsRow, ProfitReport } from "../types";

/** حدّا اليوم بتوقيت الرياض: من بداية «from» إلى بداية ما بعد «to» */
export function dayRange(from: string, to: string): { start: string; end: string } {
  return { start: riyadhDayStart(from).toISOString(), end: riyadhDayStart(addCalendarDays(to, 1)).toISOString() };
}

async function namesOf(db: Executor, ids: readonly (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => !!id))];
  if (unique.length === 0) return new Map();
  const rows = await db.select("staff", { columns: ["id", "display_name"], filters: [inList("id", unique)] });
  return new Map(rows.map((r) => [r.id, r.display_name]));
}

async function codesOf(db: Executor, ids: readonly string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await db.select("requests", { columns: ["id", "code"], filters: [inList("id", unique)] });
  return new Map(rows.map((r) => [r.id, r.code]));
}

/** من ينفّذ المدفوعات: خيارات فلتر الموظف */
export async function loadStaffOptions(db: Executor): Promise<{ id: string; name: string }[]> {
  const rows = await db.select("staff", { columns: ["id", "display_name", "role", "active"], order: [{ column: "display_name" }] });
  return rows.filter((r) => r.role !== "agent").map((r) => ({ id: r.id, name: r.display_name }));
}

export interface PaymentListRow extends PaymentsRow {
  request_code: string;
  actor_name: string | null;
  reconciled_by_name: string | null;
}

/** سجل المدفوعات والمستردات بالفلاتر. الحد الأقصى 2000 صف للتقرير الواحد */
export async function loadPayments(db: Executor, f: PaymentsFilters): Promise<{ rows: PaymentListRow[]; truncated: boolean }> {
  const { start, end } = dayRange(f.from, f.to);
  const filters: Filter[] = [gte("at", start), lt("at", end)];
  if (f.method) filters.push(eq("method", f.method));
  if (f.staff) filters.push(eq("actor", f.staff));
  if (f.kind) filters.push(eq("kind", f.kind));
  if (f.unreconciled) filters.push(eq("method", "manual_link"), eq("kind", "payment"), isNull("reconciled_at"));
  const limit = 2000;
  const payments = await db.select("payments", { filters, order: [{ column: "at", ascending: false }], limit: limit + 1 });
  const truncated = payments.length > limit;
  const rows = payments.slice(0, limit);
  const [codes, names] = await Promise.all([codesOf(db, rows.map((r) => r.request_id)), namesOf(db, rows.flatMap((r) => [r.actor, r.reconciled_by]))]);
  return {
    truncated,
    rows: rows.map((r) => ({
      ...r,
      request_code: codes.get(r.request_id) ?? "—",
      actor_name: r.actor ? (names.get(r.actor) ?? null) : null,
      reconciled_by_name: r.reconciled_by ? (names.get(r.reconciled_by) ?? null) : null,
    })),
  };
}

/* ───────────── الكاش اليومي ───────────── */

export interface MyCashDay {
  day: string;
  /** ما يحسبه النظام من كاشك في اليوم */
  system: number;
  closing: CashClosingsRow | null;
  /** دفعات الكاش واستردداته باسمك في اليوم */
  payments: { id: string; at: string; kind: PaymentsRow["kind"]; amount: number; request_code: string }[];
  /** آخر الإغلاقات */
  recent: CashClosingsRow[];
}

export async function loadMyCashDay(db: Executor, staffId: string, day: string): Promise<MyCashDay> {
  const { start, end } = dayRange(day, day);
  const [system, closing, payments, recent] = await Promise.all([
    db.rpc("cash_day_system", { p_day: day }),
    db.selectOne("cash_closings", { filters: [eq("staff_id", staffId), eq("day", day)] }),
    db.select("payments", {
      filters: [eq("actor", staffId), eq("method", "cash"), gte("at", start), lt("at", end)],
      order: [{ column: "at", ascending: true }],
    }),
    db.select("cash_closings", { filters: [eq("staff_id", staffId)], order: [{ column: "day", ascending: false }], limit: 14 }),
  ]);
  const codes = await codesOf(db, payments.map((p) => p.request_id));
  return {
    day,
    system: Number(system),
    closing,
    payments: payments.map((p) => ({ id: p.id, at: p.at, kind: p.kind, amount: p.amount, request_code: codes.get(p.request_id) ?? "—" })),
    recent,
  };
}

export interface ClosingRow {
  /** معرّف الإغلاق، أو null لكاش بلا إغلاق مرسل */
  id: string | null;
  staff_id: string;
  staff_name: string;
  day: string;
  counted: number | null;
  system: number;
  status: "submitted" | "approved" | "missing";
  note: string | null;
  at: string | null;
}

/** إغلاقات الكاش للقائد: المرسلة والمعتمدة، مع الأيام التي فيها كاش بلا إغلاق (آخر 30 يوماً) */
export async function loadClosings(db: Executor, from: string, to: string): Promise<ClosingRow[]> {
  const { start, end } = dayRange(from, to);
  const [closings, cash] = await Promise.all([
    db.select("cash_closings", { filters: [gte("day", from), lt("day", addCalendarDays(to, 1))], order: [{ column: "day", ascending: false }], limit: 1000 }),
    db.select("payments", { filters: [eq("method", "cash"), gte("at", start), lt("at", end)], limit: 5000 }),
  ]);
  const names = await namesOf(db, [...closings.map((c) => c.staff_id), ...cash.map((p) => p.actor)]);
  const rows: ClosingRow[] = closings.map((c) => ({
    id: c.id,
    staff_id: c.staff_id,
    staff_name: names.get(c.staff_id) ?? "—",
    day: c.day,
    counted: c.counted,
    system: c.system,
    status: c.status,
    note: c.note,
    at: c.at,
  }));
  // كاش بلا إغلاق: مجموع (موظف، يوم) من المدفوعات
  const have = new Set(closings.map((c) => `${c.staff_id}|${c.day}`));
  const sums = new Map<string, { staff_id: string; day: string; system: number }>();
  for (const p of cash) {
    if (!p.actor) continue;
    const day = riyadhDate(p.at);
    const key = `${p.actor}|${day}`;
    if (have.has(key)) continue;
    const s = sums.get(key) ?? { staff_id: p.actor, day, system: 0 };
    s.system += p.kind === "payment" ? p.amount : -p.amount;
    sums.set(key, s);
  }
  for (const s of sums.values()) {
    rows.push({ id: null, staff_id: s.staff_id, staff_name: names.get(s.staff_id) ?? "—", day: s.day, counted: null, system: s.system, status: "missing", note: null, at: null });
  }
  return rows.sort((a, b) => b.day.localeCompare(a.day) || a.staff_name.localeCompare(b.staff_name, "ar"));
}

/* ───────────── الفواتير ───────────── */

export interface InvoiceListRow {
  id: string;
  number: number;
  kind: InvoicesRow["kind"];
  type: InvoicesRow["type"];
  is_trial: boolean;
  request_id: string;
  request_code: string;
  issued_at: string;
  total: number;
  vat_amount: number;
  buyer_name: string | null;
  /** صدر لها إشعار دائن (للفاتورة) */
  credited: boolean;
  /** للإشعار: رقم فاتورته الأصلية */
  original_number: number | null;
  token_revoked_at: string | null;
}

export async function loadInvoices(db: Executor, from: string, to: string): Promise<{ rows: InvoiceListRow[]; truncated: boolean }> {
  const { start, end } = dayRange(from, to);
  const limit = 2000;
  const found = await db.select("invoices", {
    columns: ["id", "number", "kind", "type", "is_trial", "request_id", "issued_at", "total", "vat_amount", "buyer", "original_invoice_id", "token_revoked_at"],
    filters: [gte("issued_at", start), lt("issued_at", end)],
    order: [{ column: "issued_at", ascending: false }, { column: "number", ascending: false }],
    limit: limit + 1,
  });
  const truncated = found.length > limit;
  const rows = found.slice(0, limit);
  const originals = rows.map((r) => r.original_invoice_id).filter((v): v is string => !!v);
  const [codes, credits, origRows] = await Promise.all([
    codesOf(db, rows.map((r) => r.request_id)),
    rows.length ? db.select("invoices", { columns: ["original_invoice_id"], filters: [inList("original_invoice_id", rows.map((r) => r.id))] }) : Promise.resolve([]),
    originals.length ? db.select("invoices", { columns: ["id", "number"], filters: [inList("id", originals)] }) : Promise.resolve([]),
  ]);
  const credited = new Set(credits.map((c) => c.original_invoice_id));
  const orig = new Map(origRows.map((o) => [o.id, o.number]));
  return {
    truncated,
    rows: rows.map((r) => ({
      id: r.id,
      number: Number(r.number),
      kind: r.kind,
      type: r.type,
      is_trial: r.is_trial,
      request_id: r.request_id,
      request_code: codes.get(r.request_id) ?? "—",
      issued_at: r.issued_at,
      total: r.total,
      vat_amount: r.vat_amount,
      buyer_name: r.buyer?.name ?? null,
      credited: credited.has(r.id),
      original_number: r.original_invoice_id ? Number(orig.get(r.original_invoice_id) ?? 0) || null : null,
      token_revoked_at: r.token_revoked_at,
    })),
  };
}

export interface InvoiceDetail {
  invoice: InvoicesRow;
  request_code: string;
  credited_by: { id: string; number: number } | null;
  original: { id: string; number: number } | null;
  /** عنوان المركز من الإعدادات (يُستعمل إن لم يكن في نسخة الفاتورة): فارغ حتى يعبّيه المالك */
  center_address: string | null;
}

export async function loadInvoice(db: Executor, id: string): Promise<InvoiceDetail | null> {
  const invoice = await db.selectOne("invoices", { filters: [eq("id", id)] });
  if (!invoice) return null;
  const [codes, credit, original, center] = await Promise.all([
    codesOf(db, [invoice.request_id]),
    invoice.kind === "invoice" ? db.selectOne("invoices", { columns: ["id", "number"], filters: [eq("original_invoice_id", invoice.id)] }) : Promise.resolve(null),
    invoice.original_invoice_id ? db.selectOne("invoices", { columns: ["id", "number"], filters: [eq("id", invoice.original_invoice_id)] }) : Promise.resolve(null),
    db.selectOne("settings", { filters: [eq("key", "center")] }),
  ]);
  const address = (center?.value as { invoice_address?: string | null } | undefined)?.invoice_address ?? null;
  return {
    invoice,
    request_code: codes.get(invoice.request_id) ?? "—",
    credited_by: credit ? { id: credit.id, number: Number(credit.number) } : null,
    original: original ? { id: original.id, number: Number(original.number) } : null,
    center_address: address && address.trim() ? address.trim() : null,
  };
}

/* ───────────── الربح ───────────── */

export async function loadProfit(db: Executor, from: string, to: string): Promise<ProfitReport> {
  return db.rpc("profit_report", { p_from: from, p_to: to });
}
