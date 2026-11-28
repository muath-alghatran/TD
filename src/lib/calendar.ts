/**
 * منطق تقويم الحجز — دوال نقية تُختبر: شبكة الشهر من السبت إلى الجمعة، ونافذة الأشهر
 * الثلاثة من اليوم، والأيام المغلقة (الجمعة)، وأول يوم يُحجز (الغد حسب min_lead_days)،
 * والمواعيد الماضية في يوم اليوم إن سُمح بحجزه.
 */
import type { BookingPeriodRow, BookingRulesRow } from "@/data/booking";

/** منتصف الليل المحلي */
export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** نفس اليوم بعد n شهر — ويُقصّ لآخر الشهر إن لم يوجد اليوم فيه (31 ← 28) */
export function addMonths(d: Date, n: number): Date {
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), lastDay));
}

export interface BookingWindow {
  /** اليوم */
  start: Date;
  /** آخر يوم يُحجز فيه: بعد window_months من اليوم */
  end: Date;
}

export function bookingWindow(today: Date, months: number): BookingWindow {
  const start = startOfDay(today);
  return { start, end: addMonths(start, months) };
}

/** الأشهر التي يتنقل بينها التقويم: الحالي والثلاثة القادمة */
export function windowMonths(window: BookingWindow): { year: number; month: number }[] {
  const out: { year: number; month: number }[] = [];
  let y = window.start.getFullYear();
  let m = window.start.getMonth();
  while (y < window.end.getFullYear() || (y === window.end.getFullYear() && m <= window.end.getMonth())) {
    out.push({ year: y, month: m });
    m++;
    if (m === 12) {
      m = 0;
      y++;
    }
  }
  return out;
}

/** عمود اليوم في الأسبوع الذي يبدأ بـ weekStartsOn (6 = السبت): السبت 0 … الجمعة 6 */
export function weekColumn(d: Date, weekStartsOn: number): number {
  return (d.getDay() - weekStartsOn + 7) % 7;
}

/** أسابيع الشهر صفوفاً من سبعة أيام، والخانات خارج الشهر null */
export function monthGrid(year: number, month: number, weekStartsOn: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: weekColumn(first, weekStartsOn) }, () => null);
  for (let day = 1; day <= days; day++) cells.push(new Date(year, month, day));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** أسماء الأيام بترتيب الأعمدة — ترقيم getDay: 0 الأحد */
const WEEKDAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const WEEKDAY_SHORT = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

export function weekdayHeaders(weekStartsOn: number): { name: string; short: string; day: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = (weekStartsOn + i) % 7;
    return { name: WEEKDAY_NAMES[day], short: WEEKDAY_SHORT[day], day };
  });
}

export type DayState = "open" | "closed" | "past" | "soon" | "beyond";

/** نفس اليوم بعد n يوماً */
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/**
 * حالة يوم في التقويم: مفتوح، أو مغلق (الجمعة)، أو مضى، أو قريب (اليوم وما قبل أول يوم يُحجز
 * حسب min_lead_days)، أو بعد نافذة الحجز.
 */
export function dayState(
  d: Date,
  rules: Pick<BookingRulesRow, "closed_weekdays"> & Partial<Pick<BookingRulesRow, "min_lead_days">>,
  window: BookingWindow,
): DayState {
  const day = startOfDay(d);
  if (day < window.start) return "past";
  if (day > window.end) return "beyond";
  if (day < addDays(window.start, rules.min_lead_days ?? 0)) return "soon";
  if (rules.closed_weekdays.includes(day.getDay())) return "closed";
  return "open";
}

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export interface Slot {
  time: string;
  /** مضى وقته في يوم اليوم */
  past: boolean;
}

/** مواعيد الفترة، والماضي منها معطّل إن كان اليوم هو يوم اليوم */
export function periodSlots(period: Pick<BookingPeriodRow, "slots">, day: Date, now: Date): Slot[] {
  const today = sameDay(day, now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return period.slots.map((time) => ({ time, past: today && minutesOf(time) <= nowMinutes }));
}

/** الفترة لها موعد واحد على الأقل متاح */
export function periodOpen(period: Pick<BookingPeriodRow, "slots">, day: Date, now: Date): boolean {
  return periodSlots(period, day, now).some((s) => !s.past);
}

/** يوم مفتوح وفيه موعد متاح (يوم اليوم قد تنتهي مواعيده) */
export function dayHasSlots(d: Date, rules: BookingRulesRow, window: BookingWindow, now: Date): boolean {
  return dayState(d, rules, window) === "open" && rules.periods.some((p) => periodOpen(p, d, now));
}
