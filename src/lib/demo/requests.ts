/**
 * جدول الطلبات التجريبي — نفس أسماء واجهة القاعدة القادمة: createRequest · listRequests ·
 * updateRequest. الدوال غير متزامنة من الآن حتى يصير مصدرها Supabase بلا تغيير في الشاشات.
 */
import { orderCode } from "@/lib/orders";
import { DEMO_KEYS, readJson, writeJson } from "./storage";
import type { DemoRole, NewRequest, PaymentConfirmation, PaymentType, RequestRow, RequestStage } from "./types";

function readAll(): RequestRow[] {
  const rows = readJson<RequestRow[]>(DEMO_KEYS.requests, []);
  return Array.isArray(rows) ? rows : [];
}

function writeAll(rows: RequestRow[]): void {
  writeJson(DEMO_KEYS.requests, rows);
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** ينشئ صفاً كاملاً من بيانات النموذج — منفصل عن الكتابة ليُختبر ويُستعمل لطلبات المثال */
export function buildRequest(input: NewRequest, now: Date = new Date(), id: string = newId()): RequestRow {
  const at = now.toISOString();
  return {
    ...input,
    id,
    code: orderCode(id),
    stage: "requested",
    approved_date: null,
    approved_time: null,
    amount: null,
    payment_type: null,
    payment_confirmation: null,
    promise_days_min: input.promise_days_min ?? null,
    promise_days_max: input.promise_days_max ?? null,
    created_at: at,
    updated_at: at,
    approved_at: null,
    paid_at: null,
    delivered_at: null,
    cancelled_at: null,
    cancel_reason: null,
    history: [{ stage: "requested", at, by: "customer" }],
  };
}

/** طلب جديد بحالة «تحت المراجعة» */
export async function createRequest(input: NewRequest): Promise<RequestRow> {
  const row = buildRequest(input);
  writeAll([...readAll(), row]);
  return row;
}

export interface RequestFilter {
  customer_phone?: string;
}

/** الأحدث أولاً */
export function sortNewestFirst(rows: readonly RequestRow[]): RequestRow[] {
  return [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function filterRequests(rows: readonly RequestRow[], filter: RequestFilter = {}): RequestRow[] {
  return sortNewestFirst(filter.customer_phone ? rows.filter((r) => r.customer_phone === filter.customer_phone) : rows);
}

export async function listRequests(filter: RequestFilter = {}): Promise<RequestRow[]> {
  return filterRequests(readAll(), filter);
}

export async function getRequest(id: string): Promise<RequestRow | null> {
  return readAll().find((r) => r.id === id) ?? null;
}

/**
 * يحدّث طلباً. تغيير المرحلة يُسجَّل في السجل مع الدور الذي غيّرها، وتواريخ المراحل
 * (الاعتماد، الدفع، التسليم، الإلغاء) تُملأ تلقائياً أول مرة.
 */
export async function updateRequest(
  id: string,
  patch: Partial<Omit<RequestRow, "id" | "code" | "created_at" | "history">>,
  by: DemoRole | "customer" = "supervisor",
): Promise<RequestRow | null> {
  const rows = readAll();
  const index = rows.findIndex((r) => r.id === id);
  if (index < 0) return null;
  const next = applyPatch(rows[index], patch, by, new Date());
  rows[index] = next;
  writeAll(rows);
  return next;
}

export function applyPatch(
  row: RequestRow,
  patch: Partial<Omit<RequestRow, "id" | "code" | "created_at" | "history">>,
  by: DemoRole | "customer",
  now: Date,
): RequestRow {
  const at = now.toISOString();
  const next: RequestRow = { ...row, ...patch, updated_at: at };
  if (patch.stage && patch.stage !== row.stage) {
    next.history = [...row.history, { stage: patch.stage, at, by }];
    const stampKey: Partial<Record<RequestStage, keyof RequestRow>> = {
      confirmed: "approved_at",
      paid: "paid_at",
      delivered: "delivered_at",
      cancelled: "cancelled_at",
    };
    const key = stampKey[patch.stage];
    if (key && !next[key]) (next as unknown as Record<string, unknown>)[key] = at;
  }
  return next;
}

/* — إجراءات اللوحة: كلها فوق updateRequest — */

export interface Approval {
  date: string;
  time: string;
  /** بالهللة */
  amount: number;
  payment_type: PaymentType;
}

/** «إرسال على واتساب» بعد الاعتماد: يثبّت الموعد والمبلغ ونوعه، وينقل الطلب لمرحلة التأكيد */
export function approveRequest(id: string, approval: Approval, by: DemoRole): Promise<RequestRow | null> {
  return updateRequest(
    id,
    {
      stage: "confirmed",
      approved_date: approval.date,
      approved_time: approval.time,
      amount: approval.amount,
      payment_type: approval.payment_type,
    },
    by,
  );
}

/** «تأكيد الدفع» (محاكاة ميسّر) أو «تأكيد استلام الكاش» (للمشرف) — الاثنان إلى مرحلة الدفع */
export function confirmPayment(id: string, via: PaymentConfirmation, by: DemoRole): Promise<RequestRow | null> {
  return updateRequest(id, { stage: "paid", payment_confirmation: via }, by);
}

export function setStage(id: string, stage: RequestStage, by: DemoRole): Promise<RequestRow | null> {
  return updateRequest(id, { stage }, by);
}

export function cancelRequest(id: string, reason: string, by: DemoRole): Promise<RequestRow | null> {
  return updateRequest(id, { stage: "cancelled", cancel_reason: reason || null }, by);
}

/** «طلبات مثال» تُضاف فوق الموجود */
export async function addRequests(rows: RequestRow[]): Promise<void> {
  writeAll([...readAll(), ...rows]);
}

/** «تصفير»: يمسح المخزن كله — الطلبات ووثائقها وتعديلات الأسعار ودخول العميل. يبقى دور اللوحة فقط */
export async function resetDemo(): Promise<void> {
  writeJson(DEMO_KEYS.requests, null);
  writeJson(DEMO_KEYS.documents, null);
  writeJson(DEMO_KEYS.prices, null);
  writeJson(DEMO_KEYS.user, null);
}
