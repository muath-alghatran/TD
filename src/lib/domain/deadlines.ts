/**
 * المهل والطوابير وقت القراءة (برومت v3.0: القرار 10، والملحق ب 2 و6.3 و9.1 و10.11): لا مهام مجدولة
 * في هذه الجولة، فوقت الرد الباقي وانتهاء رابط الدفع و«الوعد مهدد» تُحسب هنا من أعمدة الطلب.
 */
import type { Instant, PaymentStatus } from "./types";
import {
  addCalendarDays,
  addWorkingTime,
  clockToMinutes,
  countWorkingDays,
  DEFAULT_CALENDAR,
  DEFAULT_OUTSIDE_HOURS_OFFSET_HOURS,
  dueAt,
  HOUR_MS,
  pauseAdjusted,
  riyadhDate,
  riyadhDayStart,
  riyadhParts,
  riyadhTime,
  toMs,
  type DueSettings,
  type WorkingCalendar,
  type WorkingHoursInput,
} from "./working-hours";

export const DEFAULT_REPLY_WINDOW_HOURS = 12;
export const DEFAULT_PAYMENT_WINDOW_HOURS = 12;
/** آخر ساعتين: الطلب يتلون في طابور وعد 12 ساعة */
export const URGENT_WINDOW_MS = 2 * HOUR_MS;

/** مفاتيح الإعدادات التي تحكم المهل (خطة v3.0 القسم 3) */
export interface DeadlineSettings extends DueSettings {
  reply_window_hours?: number | null;
  payment_window_hours?: number | null;
}

export const DEFAULT_DEADLINE_SETTINGS: DeadlineSettings = {
  ...DEFAULT_CALENDAR,
  outside_hours_offset_hours: DEFAULT_OUTSIDE_HOURS_OFFSET_HOURS,
  reply_window_hours: DEFAULT_REPLY_WINDOW_HOURS,
  payment_window_hours: DEFAULT_PAYMENT_WINDOW_HOURS,
};

/** أعمدة عدّاد الرد في requests */
export interface ReplyTimer {
  submitted_at: Instant;
  /** مجموع مدد «بانتظار بيانات منك» المنتهية */
  paused_ms?: number | null;
  /** بداية الإيقاف الجاري، أو null */
  awaiting_since?: Instant | null;
}

export interface DeadlineClock {
  /** الموعد الفعلي، أو null والعدّاد متوقف (ينتظر العميل) */
  due: Date | null;
  /** الباقي بساعة الحائط (لا يقل عن صفر)، وثابت عند لحظة الإيقاف ما دام متوقفاً */
  remaining_ms: number;
  paused: boolean;
  overdue: boolean;
  /** في آخر ساعتين ولم ينتهِ */
  urgent: boolean;
}

/** موعد الرد: الإرسال + 12 ساعة بعد إزاحة مدد الإيقاف المنتهية، بقاعدة الدوام */
export function replyDueAt(timer: ReplyTimer, settings: DeadlineSettings): Date {
  const window = settings.reply_window_hours ?? DEFAULT_REPLY_WINDOW_HOURS;
  return dueAt(pauseAdjusted(timer.submitted_at, timer.paused_ms), window, settings);
}

/** عدّاد الرد الآن، مع الإيقاف في «بانتظار بيانات منك» */
export function replyClock(timer: ReplyTimer, now: Instant, settings: DeadlineSettings): DeadlineClock {
  const due = replyDueAt(timer, settings);
  if (timer.awaiting_since != null) {
    const remaining = Math.max(0, due.getTime() - toMs(timer.awaiting_since));
    return { due: null, remaining_ms: remaining, paused: true, overdue: remaining === 0, urgent: false };
  }
  return clockAt(due, now);
}

/** استئناف العدّاد بعد أن يكمل العميل بياناته: المدة الجارية تُضاف إلى paused_ms */
export function resumeTimer(timer: ReplyTimer, now: Instant): { paused_ms: number; awaiting_since: null } {
  const base = Math.max(0, timer.paused_ms ?? 0);
  if (timer.awaiting_since == null) return { paused_ms: base, awaiting_since: null };
  return { paused_ms: base + Math.max(0, toMs(now) - toMs(timer.awaiting_since)), awaiting_since: null };
}

/** انتهاء رابط الدفع: وقت «أرسلتها» + 12 ساعة بقاعدة الدوام */
export function paymentDueAt(sentAt: Instant, settings: DeadlineSettings): Date {
  return dueAt(sentAt, settings.payment_window_hours ?? DEFAULT_PAYMENT_WINDOW_HOURS, settings);
}

/** عدّاد رابط الدفع، أو null قبل «أرسلتها» (فتح wa.me وحده لا يبدأ المهلة) */
export function paymentClock(sentAt: Instant | null | undefined, now: Instant, settings: DeadlineSettings): (DeadlineClock & { expired: boolean }) | null {
  if (sentAt == null) return null;
  const clock = clockAt(paymentDueAt(sentAt, settings), now);
  return { ...clock, expired: clock.overdue };
}

/**
 * حالة الدفع وقت القراءة (بلا مهام مجدولة، الملحق ب 9.1): «غير مدفوع» برابط انتهت مهلته يُعرض «انتهت
 * مهلة الدفع»، والمرحلة تبقى «معتمد». غيره كما هو.
 */
export function paymentStatusAt(
  request: { payment_status: PaymentStatus; payment_link_sent_at?: Instant | null },
  now: Instant,
  settings: DeadlineSettings,
): PaymentStatus {
  if (request.payment_status !== "unpaid" || request.payment_link_sent_at == null) return request.payment_status;
  return paymentClock(request.payment_link_sent_at, now, settings)?.expired ? "expired" : "unpaid";
}

function clockAt(due: Date, now: Instant): DeadlineClock {
  const left = due.getTime() - toMs(now);
  return { due, remaining_ms: Math.max(0, left), paused: false, overdue: left <= 0, urgent: left > 0 && left <= URGENT_WINDOW_MS };
}

/* ───────────── «الوعد مهدد» بتعريف واحد (الملحق ب 6.3 و10.11) ───────────── */

export type PromiseRisk = "ok" | "at_risk" | "broken";

export interface PromiseRiskInput {
  now: Instant;
  /** تاريخ الوعد «YYYY-MM-DD» (من promiseDate) */
  due_date: string;
  /** استلام الناقل، أو null قبله */
  picked_up_at?: Instant | null;
  /** أقصى أيام شحن المدينة من مصدر الطلب، أو null إن لم تُعرف */
  city_ship_days?: number | null;
}

export interface PromiseRiskResult {
  risk: PromiseRisk;
  /** أيام العمل الباقية بعد اليوم حتى يوم الوعد شاملاً */
  remaining_days: number;
}

/**
 * قبل استلام الناقل: مهدد إذا قلّت أيام العمل الباقية عن أيام شحن المدينة. بعده (أو بلا أيام شحن
 * معروفة): مهدد قبل الكسر بيوم، أي ويوم واحد أو أقل باقٍ. مكسور بعد مضي يوم الوعد.
 */
export function promiseRisk(input: PromiseRiskInput, cal: WorkingCalendar): PromiseRiskResult {
  const today = riyadhDate(input.now);
  if (today > input.due_date) return { risk: "broken", remaining_days: 0 };
  const remaining = countWorkingDays(today, input.due_date, cal);
  const shipDays = input.city_ship_days;
  const atRisk = input.picked_up_at == null && shipDays != null ? remaining < shipDays : remaining <= 1;
  return { risk: atRisk ? "at_risk" : "ok", remaining_days: remaining };
}

/* ───────────── ساعات بلا تذكيرات، وطوابير الشحن والإرجاع ───────────── */

export interface QuietHours {
  from: string;
  to: string;
}

/** لا تذكير بين 22:00 و8:00 (الملحق ب 2) */
export const DEFAULT_QUIET_HOURS: QuietHours = { from: "22:00", to: "08:00" };

/** هل اللحظة داخل ساعات بلا تذكيرات؟ الفترة قد تعبر منتصف الليل */
export function isQuietTime(at: Instant, quiet: QuietHours | null | undefined): boolean {
  if (!quiet) return false;
  const minute = riyadhParts(at).minute;
  const from = clockToMinutes(quiet.from);
  const to = clockToMinutes(quiet.to);
  if (from === to) return false;
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}

/** أول لحظة يُسمح فيها بالتذكير: اللحظة نفسها، أو نهاية الساعات الهادئة */
export function quietTimeEnd(at: Instant, quiet: QuietHours | null | undefined): Date {
  const t = toMs(at);
  if (!quiet || !isQuietTime(t, quiet)) return new Date(t);
  const { date, minute } = riyadhParts(t);
  const to = clockToMinutes(quiet.to);
  return riyadhTime(minute < to ? date : addCalendarDays(date, 1), to);
}

/** شحنة بلا حركة منذ عدد أيام عمل من الإعدادات (stale_shipment_days) — طابور «راجع التتبع اليوم» */
export function isShipmentStale(lastMovementAt: Instant, now: Instant, staleDays: number | null | undefined, cal: WorkingCalendar): boolean {
  if (staleDays == null || staleDays <= 0) return false;
  return countWorkingDays(lastMovementAt, now, cal) >= staleDays;
}

/**
 * فات يوم الوصول المتوقع للشحنة. «الوصول المتوقع» يوم يدخله المشرف بلا ساعة ويُحفظ بساعة ثابتة 12:00،
 * فالشحنة متأخرة من أول اليوم التالي بتوقيت الرياض، لا من ظهر يوم وصولها (القرار 384).
 */
export function isArrivalOverdue(expectedAt: Instant | null | undefined, now: Instant): boolean {
  return expectedAt != null && riyadhDate(expectedAt) < riyadhDate(now);
}

/**
 * نافذة طلب الإرجاع: أيام تقويمية من الاستلام (return_days، 7 افتراضياً) حتى نهاية آخر يوم بتوقيت
 * الرياض. الاستلام يوم 1 ← آخر يوم 8.
 */
export function returnWindow(deliveredAt: Instant, now: Instant, returnDays: number = 7): { open: boolean; closes_at: Date } {
  const closes = riyadhDayStart(addCalendarDays(riyadhDate(deliveredAt), Math.max(0, Math.floor(returnDays)) + 1));
  const t = toMs(now);
  return { open: t >= toMs(deliveredAt) && t < closes.getTime(), closes_at: closes };
}

/** البلاغ السريع عن التلف (damage_report_hours، 48 افتراضياً) من تسليم الناقل. بعدها مسار العدول أو الضمان */
export function quickDamageWindow(deliveredAt: Instant, now: Instant, hours: number = 48): { quick: boolean; ends_at: Date } {
  const ends = new Date(toMs(deliveredAt) + Math.max(0, hours) * HOUR_MS);
  return { quick: toMs(now) < ends.getTime(), ends_at: ends };
}

export interface AgentReplySettings extends WorkingCalendar {
  /** دوام مندوب الرياض، أو null فيُستعمل دوام المركز */
  agent_hours?: WorkingHoursInput | null;
  /** مهلة رد المندوب بساعات دوامه — الافتراضي 2 */
  agent_reply_hours?: number | null;
}

/** موعد رد المندوب على «التوفر والسعر»: ساعتان من دوامه (الملحق أ 6.5) */
export function agentReplyDueAt(start: Instant, settings: AgentReplySettings): Date {
  const hours = settings.agent_reply_hours ?? 2;
  return addWorkingTime(start, Math.max(0, hours) * HOUR_MS, {
    hours: settings.agent_hours ?? settings.hours,
    holidays: settings.holidays,
    seasons: settings.agent_hours ? [] : settings.seasons,
  });
}
