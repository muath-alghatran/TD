/**
 * أوقات اللوحة بتوقيت الرياض وأرقام لاتينية (CLAUDE.md)، وحالة عدّاد الوعد (CountdownBadge). دوال
 * صافية: نفس النتيجة في الخادم والمتصفح، فلا اختلاف عند الترطيب. «آخر ساعتين» من تعريف واحد:
 * URGENT_WINDOW_MS في src/lib/domain/deadlines.ts.
 */
import { URGENT_WINDOW_MS } from "@/lib/domain/deadlines";

export const ADMIN_TIME_ZONE = "Asia/Riyadh";

export type Instant = string | number | Date;

function toMs(at: Instant): number {
  return at instanceof Date ? at.getTime() : typeof at === "number" ? at : Date.parse(at);
}

const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: ADMIN_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const WEEKDAY = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: ADMIN_TIME_ZONE, weekday: "long" });
const DAY_MONTH = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: ADMIN_TIME_ZONE, day: "numeric", month: "long" });

/** «19:31» */
export function formatClock(at: Instant): string {
  return CLOCK.format(toMs(at));
}

/** «الخميس» */
export function formatWeekday(at: Instant): string {
  return WEEKDAY.format(toMs(at));
}

/** «الخميس 17 ديسمبر، 19:31» — السجل الزمني والتنبيهات */
export function formatDayTime(at: Instant): string {
  const ms = toMs(at);
  return `${WEEKDAY.format(ms)} ${DAY_MONTH.format(ms)}، ${CLOCK.format(ms)}`;
}

/** «الخميس 17 ديسمبر» */
export function formatDay(at: Instant): string {
  const ms = toMs(at);
  return `${WEEKDAY.format(ms)} ${DAY_MONTH.format(ms)}`;
}

/** «قبل السبت 11:00» — الموعد نفسه، بلا حاجة للساعة الحالية */
export function formatDue(at: Instant): string {
  return `قبل ${formatWeekday(at)} ${formatClock(at)}`;
}

function plural(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}

/** مدة بالكلمات: «3 ساعات و20 دقيقة»، «ساعتان»، «أقل من دقيقة» — لقارئ الشاشة والتلميح */
export function durationLong(ms: number): string {
  const minutes = Math.floor(Math.abs(ms) / 60_000);
  if (minutes < 1) return "أقل من دقيقة";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (days) parts.push(plural(days, "يوم", "يومان", "أيام", "يوماً"));
  if (hours) parts.push(plural(hours, "ساعة", "ساعتان", "ساعات", "ساعة"));
  if (mins && !days) parts.push(plural(mins, "دقيقة", "دقيقتان", "دقائق", "دقيقة"));
  return parts.join(" و");
}

/** مدة مختصرة للشارة: «3س 20د»، «45د»، «يوم و4س» */
export function durationShort(ms: number): string {
  const minutes = Math.floor(Math.abs(ms) / 60_000);
  if (minutes < 1) return "أقل من دقيقة";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days) {
    const word = plural(days, "يوم", "يومان", "أيام", "يوماً");
    return hours ? `${word} و${hours}س` : word;
  }
  if (hours) return mins ? `${hours}س ${mins}د` : `${hours}س`;
  return `${mins}د`;
}

/** «قبل 5 دقائق»، «قبل ساعتين» — للتنبيهات بعد الترطيب فقط (يحتاج الساعة الحالية) */
export function timeAgo(at: Instant, nowMs: number): string {
  const diff = nowMs - toMs(at);
  if (diff < 60_000) return "الآن";
  return `قبل ${durationLong(diff)}`;
}

export type CountdownTone = "idle" | "normal" | "urgent" | "overdue" | "paused";

export interface CountdownInput {
  /** الموعد، أو null والعدّاد متوقف أو غير محدد */
  due: Instant | null | undefined;
  /** الساعة الحالية بالمللي ثانية، و0 قبل الترطيب (useNow) */
  nowMs: number;
  /** بانتظار العميل: العدّاد متوقف */
  paused?: boolean;
  /** الباقي لحظة الإيقاف (remaining_ms من replyClock) */
  frozenMs?: number | null;
}

export interface CountdownState {
  tone: CountdownTone;
  /** نص الشارة */
  text: string;
  /** الجملة كاملة لقارئ الشاشة والتلميح */
  label: string;
}

/**
 * حالة العدّاد: عادي، ثم «آخر ساعتين» (urgent)، ثم «متأخر». قبل الترطيب يُكتب الموعد نفسه («قبل
 * السبت 11:00») فيتطابق الخادم والمتصفح، ثم الباقي بعده.
 */
export function countdownState({ due, nowMs, paused = false, frozenMs = null }: CountdownInput): CountdownState {
  if (paused) {
    const left = frozenMs != null && frozenMs > 0 ? `، والباقي ${durationLong(frozenMs)}` : "";
    return { tone: "paused", text: "متوقف", label: `العدّاد متوقف بانتظار العميل${left}` };
  }
  if (due == null) return { tone: "idle", text: "بلا موعد", label: "بلا موعد محدد" };
  const dueMs = toMs(due);
  if (!nowMs) return { tone: "idle", text: formatDue(dueMs), label: `الموعد ${formatDue(dueMs)}` };
  const remaining = dueMs - nowMs;
  if (remaining <= 0) {
    return { tone: "overdue", text: `متأخر ${durationShort(remaining)}`, label: `متأخر ${durationLong(remaining)} عن الموعد، وكان ${formatDue(dueMs)}` };
  }
  const tone: CountdownTone = remaining <= URGENT_WINDOW_MS ? "urgent" : "normal";
  return { tone, text: `باقي ${durationShort(remaining)}`, label: `باقي ${durationLong(remaining)}، الموعد ${formatDue(dueMs)}` };
}
