/**
 * حسابات شاشة «اليوم» (برومت v3.0 §5.2، والملحق ب 6.3 و9.1 و10.11): دوال صافية بلا قاعدة ولا React.
 * كل الطوابير تُحسب وقت القراءة من أعمدة الطلب (لا مهام مجدولة)، والمهل من src/lib/domain/deadlines.ts
 * والعدّادات بتعريف الطوابير نفسه في src/lib/admin/orders/views.ts، فلا يختلف رقم هنا عن القائمة.
 */
import { attentionText } from "@/components/admin/shipping/labels";
import { countViews, type OrderClock, type QueueFacts } from "@/lib/admin/orders/views";
import {
  isShipmentStale,
  paymentClock,
  paymentStatusAt,
  promiseRisk,
  replyClock,
  type DeadlineSettings,
} from "@/lib/domain/deadlines";
import type { Instant, RequestKind, RequestStage } from "@/lib/domain/types";
import { addCalendarDays, promiseDate, riyadhDate, toMs, type WorkingCalendar } from "@/lib/domain/working-hours";
import type { ServiceGroup, TodayAlert, TodayCounters, TodayQueueItem, TodaySlot } from "./types";

/** ما يلزم من صف الطلب */
export interface TodayRequestInput {
  id: string;
  code: string;
  kind: RequestKind;
  stage: RequestStage;
  payment_status: "unpaid" | "paid" | "refunded" | "partially_refunded" | "expired";
  payment_type: "full" | "deposit" | "cash" | null;
  customer_name: string;
  vehicle_label: string;
  service_label: string;
  submitted_at: string;
  paused_ms: number;
  awaiting_since: string | null;
  payment_link_sent_at: string | null;
  needs_attention: string | null;
  paid_at: string | null;
  promise_days_max: number | null;
  fulfillment: "fit" | "pickup" | "ship" | "local" | null;
}

const CLOSED_STAGES: readonly RequestStage[] = ["delivered", "cancelled"];
const BEFORE_APPROVAL: readonly RequestStage[] = ["requested", "awaiting_data"];

export function isOpenStage(stage: RequestStage): boolean {
  return !CLOSED_STAGES.includes(stage);
}

/** حقائق التصنيف في طوابير الطلبات لصف طلب */
export function queueFactsOf(row: TodayRequestInput, pricingIds: ReadonlySet<string>, now: Instant, settings: DeadlineSettings): QueueFacts {
  return {
    stage: row.stage,
    payment_status: paymentStatusAt(row, now, settings),
    payment_type: row.payment_type,
    awaiting_pricing: pricingIds.has(row.id),
    submitted_today: riyadhDate(row.submitted_at) === riyadhDate(now),
  };
}

/** عدّادات اليوم الثمانية: سبعة عروض ثابتة بتعريف القائمة نفسه، ومواعيد اليوم */
export function buildCounters(
  rows: readonly TodayRequestInput[],
  pricingIds: ReadonlySet<string>,
  appointmentsToday: number,
  now: Instant,
  settings: DeadlineSettings,
): TodayCounters {
  const views = countViews(rows.filter((r) => isOpenStage(r.stage)).map((r) => queueFactsOf(r, pricingIds, now, settings)));
  return { ...views, appointments_today: appointmentsToday };
}

function replyClockOf(row: TodayRequestInput, now: Instant, settings: DeadlineSettings): { clock: OrderClock; remaining: number | null; overdue: boolean; urgent: boolean } {
  const c = replyClock({ submitted_at: row.submitted_at, paused_ms: row.paused_ms, awaiting_since: row.awaiting_since }, now, settings);
  return {
    clock: { kind: "reply", due: c.due ? c.due.toISOString() : null, paused: c.paused, frozen_ms: c.paused ? c.remaining_ms : null },
    remaining: c.paused ? null : c.remaining_ms,
    overdue: c.overdue,
    urgent: c.urgent,
  };
}

function itemOf(row: TodayRequestInput, queue: "reply" | "payment", parts: { clock: OrderClock; remaining: number | null; overdue: boolean; urgent: boolean }, pricing: boolean): TodayQueueItem {
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    stage: row.stage,
    customer_name: row.customer_name,
    service_label: row.service_label,
    vehicle_label: row.vehicle_label,
    submitted_at: row.submitted_at,
    queue,
    clock: parts.clock,
    remaining_ms: parts.remaining,
    overdue: parts.overdue,
    urgent: parts.urgent,
    awaiting_pricing: pricing,
  };
}

/**
 * الترتيب بالوقت الباقي: المتأخر أولاً (الأقدم موعداً أولاً)، ثم الجاري بالأقرب انتهاءً، وفي آخرها
 * المتوقف («بانتظار بيانات منك») بالأقل باقياً. التعادل برمز الطلب فيبقى الترتيب ثابتاً.
 */
export function sortQueue(items: readonly TodayQueueItem[]): TodayQueueItem[] {
  const rank = (i: TodayQueueItem): number => (i.clock.paused ? 2 : i.overdue ? 0 : 1);
  const key = (i: TodayQueueItem): number => (i.clock.paused ? (i.clock.frozen_ms ?? 0) : i.clock.due ? toMs(i.clock.due) : Number.MAX_SAFE_INTEGER);
  return [...items].sort((a, b) => rank(a) - rank(b) || key(a) - key(b) || a.code.localeCompare(b.code));
}

/**
 * طابور وعد 12 ساعة: الطلبات قبل الاعتماد (جديد أو بانتظار بيانات العميل) بوقت الرد الباقي، وطابور
 * مهلة الدفع المنتهية: معتمد برابط «أرسلتها» انتهت مهلته ولم يُدفع (الملحق ب 9.1: المرحلة تبقى «معتمد»).
 */
export function buildQueues(
  rows: readonly TodayRequestInput[],
  pricingIds: ReadonlySet<string>,
  now: Instant,
  settings: DeadlineSettings,
): { queue: TodayQueueItem[]; expired: TodayQueueItem[] } {
  const queue: TodayQueueItem[] = [];
  const expired: TodayQueueItem[] = [];
  for (const row of rows) {
    if (BEFORE_APPROVAL.includes(row.stage)) {
      queue.push(itemOf(row, "reply", replyClockOf(row, now, settings), pricingIds.has(row.id)));
    } else if (row.stage === "confirmed" && row.payment_status === "unpaid" && row.payment_type !== "cash") {
      const c = paymentClock(row.payment_link_sent_at, now, settings);
      if (c?.expired && c.due) {
        expired.push(
          itemOf(row, "payment", { clock: { kind: "payment", due: c.due.toISOString(), paused: false, frozen_ms: null }, remaining: 0, overdue: true, urgent: false }, false),
        );
      }
    }
  }
  return { queue: sortQueue(queue), expired: sortQueue(expired) };
}

/* ───────────── المواعيد ───────────── */

/** مجموعات الخدمة من تخصص كل خدمة في الطلب. المفاتيح والتصفية كهرباء، والحجز بـ«أخرى» وحدها «أخرى» */
export function groupsOf(kind: RequestKind, specialties: readonly (string | null | undefined)[]): ServiceGroup[] {
  const set = new Set<ServiceGroup>();
  for (const s of specialties) if (s === "alignment" || s === "electrical") set.add(s);
  if (set.size === 0) set.add(kind === "keys" || kind === "tasfiya" ? "electrical" : "other");
  return (["alignment", "electrical", "other"] as const).filter((g) => set.has(g));
}

/** الموعد المعتمد، وإلا الذي طلبه العميل. null بلا موعد */
export function slotOf(row: { approved_date: string | null; approved_time: string | null; slot_date: string | null; slot_time: string | null }): { date: string; time: string; approved: boolean } | null {
  const date = row.approved_date ?? row.slot_date;
  const time = row.approved_time ?? row.slot_time;
  if (!date || !time) return null;
  return { date, time: time.slice(0, 5), approved: row.approved_date !== null || row.approved_time !== null };
}

export function sortSlots<T extends Pick<TodaySlot, "date" | "time" | "code">>(slots: readonly T[]): T[] {
  return [...slots].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.code.localeCompare(b.code));
}

/* ───────────── التنبيهات ───────────── */

const PROMISE_STAGES: readonly RequestStage[] = ["paid", "prep", "install", "ready", "shipped"];

/**
 * «وعد مهدد» بتعريف واحد (promiseRisk في deadlines.ts): طلب مدفوع بوعد أيام ومراحله بعد الدفع وقبل
 * التسليم. تاريخ الوعد من وقت الدفع بأيام العمل. استلام الناقل من الشحنة (pickedUpAt بمعرّف الطلب)،
 * وأيام شحن المدينة غير معروفة هنا فيُطبَّق شرط «يوم واحد أو أقل باقٍ».
 */
export function promiseAlerts(
  rows: readonly TodayRequestInput[],
  pickedUpAt: ReadonlyMap<string, string | null>,
  now: Instant,
  cal: WorkingCalendar,
): TodayAlert[] {
  const alerts: TodayAlert[] = [];
  for (const row of rows) {
    if (!PROMISE_STAGES.includes(row.stage) || !row.paid_at || !row.promise_days_max || row.promise_days_max <= 0) continue;
    const due = promiseDate(row.paid_at, row.promise_days_max, null, cal);
    const result = promiseRisk({ now, due_date: due, picked_up_at: pickedUpAt.get(row.id) ?? null }, cal);
    if (result.risk === "ok") continue;
    const broken = result.risk === "broken";
    alerts.push({
      id: `promise:${row.id}`,
      kind: broken ? "promise_broken" : "promise_risk",
      title: `${broken ? "وعدنا فات" : "الوعد مهدد"}: ${row.code}`,
      detail: broken ? `كان الوعد ${due}` : `الوعد ${due}، باقي ${result.remaining_days} يوم عمل`,
      href: `/orders/${encodeURIComponent(row.code)}`,
      hot: broken,
    });
  }
  return alerts;
}

export const ACTIVE_SHIPMENT_STATUSES = ["created", "picked_up", "in_transit", "out_for_delivery", "at_pickup_point"] as const;

export interface TodayShipmentInput {
  id: string;
  request_code: string | null;
  tracking_number: string | null;
  status: string;
  status_at: string | null;
  last_checked_at: string | null;
  expected_at: string | null;
  created_at: string;
}

/**
 * شحنات تُراجع اليوم: لم تُراجع اليوم (last_checked_at قبل اليوم أو بلا مراجعة وأُنشئت قبل اليوم)، أو بلا
 * حركة منذ stale_shipment_days أيام عمل، أو فات موعد وصولها (expected_at، ومنه نقل المدن).
 */
export function shipmentAlerts(
  shipments: readonly TodayShipmentInput[],
  now: Instant,
  staleDays: number | null | undefined,
  cal: WorkingCalendar,
): TodayAlert[] {
  const today = riyadhDate(now);
  const alerts: TodayAlert[] = [];
  for (const s of shipments) {
    if (!(ACTIVE_SHIPMENT_STATUSES as readonly string[]).includes(s.status)) continue;
    const late = s.expected_at !== null && toMs(s.expected_at) < toMs(now);
    const checkedToday = s.last_checked_at !== null && riyadhDate(s.last_checked_at) === today;
    const createdToday = riyadhDate(s.created_at) === today;
    const stale = isShipmentStale(s.status_at ?? s.created_at, now, staleDays, cal);
    if (!late && !stale && (checkedToday || createdToday)) continue;
    const label = s.tracking_number ? s.tracking_number : "بلا رقم تتبع";
    const reasons: string[] = [];
    if (late) reasons.push("فات موعد الوصول");
    if (stale) reasons.push("بلا حركة منذ أيام");
    if (reasons.length === 0) reasons.push("ما راجعتها اليوم");
    alerts.push({
      id: `shipment:${s.id}`,
      kind: late ? "shipment_late" : "shipment_review",
      title: `راجع التتبع: ${s.request_code ?? label}`,
      detail: `${label} — ${reasons.join("، ")}`,
      href: `/shipping/${s.id}`,
      hot: late,
    });
  }
  return alerts;
}

export interface TodayReturnInput {
  id: string;
  request_code: string | null;
  type: "withdrawal" | "our_error" | "transit_damage" | "warranty";
  status: string;
}

const RETURN_TYPE_TEXT: Readonly<Record<TodayReturnInput["type"], string>> = {
  withdrawal: "طلب إرجاع",
  our_error: "طلب إرجاع (خطؤنا)",
  transit_damage: "بلاغ تلف في الشحن",
  warranty: "مطالبة ضمان",
};

const RETURN_STATUS_TEXT: Readonly<Record<string, string>> = {
  submitted: "وصل ولم يُراجع",
  approved: "معتمد وينتظر الاستلام",
  received: "استلمنا القطعة وتنتظر الفحص",
  inspected: "فُحصت وينتظر القرار",
};

export function returnAlerts(returns: readonly TodayReturnInput[]): TodayAlert[] {
  return returns
    .filter((r) => r.status in RETURN_STATUS_TEXT && r.request_code)
    .map((r) => ({
      id: `return:${r.id}`,
      kind: "return_damage" as const,
      title: `${RETURN_TYPE_TEXT[r.type]}: ${r.request_code}`,
      detail: RETURN_STATUS_TEXT[r.status],
      href: `/orders/${encodeURIComponent(r.request_code ?? "")}`,
      hot: r.status === "submitted" || r.type === "transit_damage",
    }));
}

/** «تحتاج تدخل»: طلب مفتوح عليه علامة needs_attention */
export function attentionAlerts(rows: readonly TodayRequestInput[]): TodayAlert[] {
  return rows
    .filter((r) => isOpenStage(r.stage) && r.needs_attention && r.needs_attention.trim() !== "")
    .map((r) => ({
      id: `attention:${r.id}`,
      kind: "needs_attention" as const,
      title: `تحتاج تدخل: ${r.code}`,
      detail: attentionText((r.needs_attention ?? "").trim()),
      href: `/orders/${encodeURIComponent(r.code)}`,
      hot: true,
    }));
}

/** ترتيب التنبيهات: الساخن أولاً ثم بالنوع ثم بالمعرّف (ثابت) */
export function sortAlerts(alerts: readonly TodayAlert[]): TodayAlert[] {
  return [...alerts].sort((a, b) => Number(b.hot) - Number(a.hot) || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
}

/** نسخة التغيير للاستطلاع المحلي: عدد الطلبات وأحدث تحديث */
export function versionOf(count: number, latest: string | null): string {
  return `${count}:${latest ?? ""}`;
}

/** الأسبوع (7 أيام) الذي يبدأ بـweekStartsOn (0 = الأحد) ويحوي التاريخ */
export function weekOf(date: string, weekStartsOn: number): string[] {
  const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
  const back = (wd - weekStartsOn + 7) % 7;
  const first = addCalendarDays(date, -back);
  return Array.from({ length: 7 }, (_, i) => addCalendarDays(first, i));
}
