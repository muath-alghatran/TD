/**
 * الدوام والمهل وأيام العمل بتوقيت الرياض (برومت v3.0: القرار 10، والملحق ب البندان 2 و10.11).
 *
 * - المهلة = البداية + الساعات بساعة الحائط. الموعد الذي يقع خارج الدوام (الجمعة، العطل، قبل الدوام،
 *   بين الفترتين، بعد الإغلاق) ينتقل إلى أول دوام تالٍ + الإزاحة (ساعتان افتراضياً، بوقت الدوام).
 * - أيام التجهيز والتوصيل أيام عمل: بلا أيام الإغلاق والعطل.
 *
 * الرياض UTC+3 بلا توقيت صيفي، فالتحويل بإزاحة ثابتة ولا يُقرأ شيء من منطقة الجهاز. الوقت الحالي
 * يُمرَّر للدوال دائماً: لا new Date() بلا وسيط في هذا الملف.
 */
import { SITE } from "@/data/site";
import type { Instant } from "./types";

export const RIYADH_UTC_OFFSET_MINUTES = 180;
export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

const OFFSET_MS = RIYADH_UTC_OFFSET_MINUTES * MINUTE_MS;
/** أقصى أيام يُبحث فيها عن دوام قبل اعتبار الإعداد بلا دوام (فتُستعمل ساعة الحائط) */
const MAX_SCAN_DAYS = 400;

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** نص تاريخ ووقت بلا منطقة زمنية — يُقرأ بتوقيت الرياض لا بمنطقة الجهاز */
const NAIVE_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?)?$/;

/* ───────────── الوقت والتاريخ بتوقيت الرياض ───────────── */

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** اللحظة بالميلي ثانية. النص بلا منطقة زمنية («2026-12-17T19:31») يُقرأ بتوقيت الرياض */
export function toMs(at: Instant): number {
  let ms: number;
  if (at instanceof Date) ms = at.getTime();
  else if (typeof at === "number") ms = at;
  else {
    const naive = NAIVE_DATE_TIME.exec(at.trim());
    ms = naive
      ? Date.UTC(
          Number(naive[1]),
          Number(naive[2]) - 1,
          Number(naive[3]),
          Number(naive[4] ?? 0),
          Number(naive[5] ?? 0),
          Number(naive[6] ?? 0),
          Number((naive[7] ?? "0").padEnd(3, "0")),
        ) - OFFSET_MS
      : Date.parse(at);
  }
  if (!Number.isFinite(ms)) throw new RangeError(`وقت غير صالح: ${String(at)}`);
  return ms;
}

export function toDate(at: Instant): Date {
  return new Date(toMs(at));
}

function keyOf(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

function parseDateKey(date: string): [number, number, number] {
  const m = DATE_KEY.exec(date);
  if (!m) throw new RangeError(`تاريخ غير صالح: ${date}`);
  const parts: [number, number, number] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (check.getUTCMonth() !== parts[1] - 1 || check.getUTCDate() !== parts[2]) throw new RangeError(`تاريخ غير صالح: ${date}`);
  return parts;
}

/** هل النص تاريخ «YYYY-MM-DD» صحيح؟ */
export function isDateKey(value: string): boolean {
  if (!DATE_KEY.test(value)) return false;
  try {
    parseDateKey(value);
    return true;
  } catch {
    return false;
  }
}

export interface RiyadhParts {
  /** «YYYY-MM-DD» */
  date: string;
  year: number;
  /** 1-12 */
  month: number;
  day: number;
  /** ترقيم getDay: 0 الأحد … 5 الجمعة، 6 السبت */
  weekday: number;
  /** الدقائق من منتصف الليل */
  minute: number;
}

/** أجزاء اللحظة بتوقيت الرياض */
export function riyadhParts(at: Instant): RiyadhParts {
  const shifted = new Date(toMs(at) + OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  return {
    date: keyOf(year, month, day),
    year,
    month,
    day,
    weekday: shifted.getUTCDay(),
    minute: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

/** التاريخ «YYYY-MM-DD» بتوقيت الرياض */
export function riyadhDate(at: Instant): string {
  return riyadhParts(at).date;
}

/** منتصف الليل بتوقيت الرياض لتاريخ «YYYY-MM-DD» */
export function riyadhDayStart(date: string): Date {
  const [y, m, d] = parseDateKey(date);
  return new Date(Date.UTC(y, m - 1, d) - OFFSET_MS);
}

/** لحظة بتوقيت الرياض من تاريخ وساعة «HH:MM» (أو دقائق من منتصف الليل) */
export function riyadhTime(date: string, clock: string | number): Date {
  const minutes = typeof clock === "number" ? clock : clockToMinutes(clock);
  return new Date(riyadhDayStart(date).getTime() + minutes * MINUTE_MS);
}

/** التاريخ بعد عدد أيام تقويمية (سالب للرجوع) */
export function addCalendarDays(date: string, days: number): string {
  const [y, m, d] = parseDateKey(date);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return keyOf(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}

/** يوم الأسبوع لتاريخ «YYYY-MM-DD» (ترقيم getDay) */
export function weekdayOf(date: string): number {
  const [y, m, d] = parseDateKey(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** اليوم من تاريخ «YYYY-MM-DD» أو من لحظة (بتوقيت الرياض) */
export function dayKeyOf(day: Instant): string {
  if (typeof day === "string" && DATE_KEY.test(day)) {
    parseDateKey(day);
    return day;
  }
  return riyadhDate(day);
}

/** «16:30» ← 990 */
export function clockToMinutes(clock: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!m) throw new RangeError(`ساعة غير صالحة: ${clock}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) throw new RangeError(`ساعة غير صالحة: ${clock}`);
  return h * 60 + min;
}

/** 990 ← «16:30» */
export function minutesToClock(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

/* ───────────── الدوام والعطل والمواسم ───────────── */

/** فترة دوام من «HH:MM» إلى «HH:MM» بتوقيت الرياض */
export interface WorkingPeriod {
  from: string;
  to: string;
}

/** دوام الأسبوع: أيام الإغلاق (ترقيم getDay: 5 = الجمعة) والفترات */
export interface WorkingHours {
  closed_weekdays: readonly number[];
  periods: readonly WorkingPeriod[];
}

/** شكل جدول site: الفترات باسم opening_periods */
export interface SiteHoursShape {
  closed_weekdays: readonly number[];
  opening_periods: readonly WorkingPeriod[];
}

export type WorkingHoursInput = WorkingHours | SiteHoursShape;

/** عطلة بتاريخها، ولعطلة متصلة تاريخ آخر أيامها شاملاً */
export interface Holiday {
  date: string;
  to?: string | null;
  name?: string | null;
}

export type HolidayInput = Holiday | string;

/** موسم بتاريخين شاملين، ودوامه المختلف إن وُجد (رمضان مثلاً). بلا hours يبقى الدوام العادي */
export interface Season {
  from: string;
  to: string;
  name?: string | null;
  hours?: WorkingHoursInput | null;
}

/** التقويم الذي تُحسب به المهل وأيام العمل */
export interface WorkingCalendar {
  hours: WorkingHoursInput;
  holidays?: readonly HolidayInput[] | null;
  seasons?: readonly Season[] | null;
}

/** يوحّد شكل الدوام: periods أو opening_periods (جدول site) */
export function toWorkingHours(input: WorkingHoursInput): WorkingHours {
  const periods = "periods" in input ? input.periods : input.opening_periods;
  return { closed_weekdays: [...input.closed_weekdays], periods: periods.map(({ from, to }) => ({ from, to })) };
}

/** الدوام الحالي من src/data/site.ts: كل الأيام عدا الجمعة، 09:00-12:00 و16:00-19:30 */
export const DEFAULT_WORKING_HOURS: WorkingHours = toWorkingHours(SITE);

export const DEFAULT_CALENDAR: WorkingCalendar = { hours: DEFAULT_WORKING_HOURS, holidays: [], seasons: [] };

/** العطلة التي تشمل التاريخ، أو null */
export function holidayOn(date: string, cal: WorkingCalendar): Holiday | null {
  for (const entry of cal.holidays ?? []) {
    const h: Holiday = typeof entry === "string" ? { date: entry } : entry;
    const last = h.to && h.to > h.date ? h.to : h.date;
    if (date >= h.date && date <= last) return h;
  }
  return null;
}

/** الموسم الذي يشمل التاريخ، أو null */
export function seasonOn(date: string, cal: WorkingCalendar): Season | null {
  return (cal.seasons ?? []).find((s) => date >= s.from && date <= s.to) ?? null;
}

/** دوام اليوم: دوام موسمه إن كان له دوام، وإلا الدوام العادي */
export function hoursOn(date: string, cal: WorkingCalendar): WorkingHours {
  const season = seasonOn(date, cal);
  return toWorkingHours(season?.hours ?? cal.hours);
}

interface Interval {
  start: number;
  end: number;
}

/** فترات الفتح في اليوم بالميلي ثانية، مرتبة ومدموجة. يوم الإغلاق والعطلة بلا فترات */
function dayIntervals(date: string, cal: WorkingCalendar): Interval[] {
  if (holidayOn(date, cal)) return [];
  const hours = hoursOn(date, cal);
  if (hours.closed_weekdays.includes(weekdayOf(date))) return [];
  const dayStart = riyadhDayStart(date).getTime();
  const sorted = hours.periods
    .map((p) => ({ start: dayStart + clockToMinutes(p.from) * MINUTE_MS, end: dayStart + clockToMinutes(p.to) * MINUTE_MS }))
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const i of sorted) {
    const last = merged[merged.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else merged.push({ ...i });
  }
  return merged;
}

/** فترات الفتح في اليوم لحظاتٍ — لعرض «المركز الآن» */
export function openingIntervals(day: Instant, cal: WorkingCalendar): { start: Date; end: Date }[] {
  return dayIntervals(dayKeyOf(day), cal).map((i) => ({ start: new Date(i.start), end: new Date(i.end) }));
}

/** يوم عمل: ليس يوم إغلاق ولا عطلة وفيه فترة دوام */
export function isWorkingDay(day: Instant, cal: WorkingCalendar): boolean {
  return dayIntervals(dayKeyOf(day), cal).length > 0;
}

/** المركز مفتوح في هذه اللحظة (الفترة من بدايتها حتى قبل نهايتها) */
export function isOpen(at: Instant, cal: WorkingCalendar): boolean {
  const t = toMs(at);
  return dayIntervals(riyadhDate(t), cal).some((i) => t >= i.start && t < i.end);
}

/** داخل الدوام شاملاً لحظة الإغلاق — قاعدة المهل: الموعد عند 12:00 أو 19:30 يبقى كما هو */
function insideHoursForDeadline(t: number, cal: WorkingCalendar): boolean {
  return dayIntervals(riyadhDate(t), cal).some((i) => t >= i.start && t <= i.end);
}

/**
 * أول لحظة مفتوحة عند هذه اللحظة أو بعدها: اللحظة نفسها إن كان المركز مفتوحاً، وإلا بداية الفترة
 * التالية. null إذا الإعداد بلا دوام.
 */
export function nextOpening(at: Instant, cal: WorkingCalendar): Date | null {
  const t = toMs(at);
  let date = riyadhDate(t);
  for (let i = 0; i < MAX_SCAN_DAYS; i++, date = addCalendarDays(date, 1)) {
    for (const interval of dayIntervals(date, cal)) {
      if (t < interval.start) return new Date(interval.start);
      if (t < interval.end) return new Date(t);
    }
  }
  return null;
}

export interface CentreStatus {
  open: boolean;
  /** نهاية الفترة الحالية إن كان مفتوحاً */
  closes_at: Date | null;
  /** بداية الفترة التالية إن كان مغلقاً */
  opens_at: Date | null;
}

/** «المركز الآن»: مفتوح حتى كذا، أو مغلق ويفتح كذا */
export function centreStatus(at: Instant, cal: WorkingCalendar): CentreStatus {
  const t = toMs(at);
  const current = dayIntervals(riyadhDate(t), cal).find((i) => t >= i.start && t < i.end);
  if (current) return { open: true, closes_at: new Date(current.end), opens_at: null };
  return { open: false, closes_at: null, opens_at: nextOpening(t, cal) };
}

/**
 * يضيف وقت دوام: يبدأ من اللحظة إن كانت داخل الدوام، وإلا من أول دوام تالٍ، ويتخطى ما بين الفترات
 * والإغلاق والعطل. إعداد بلا دوام يرجع لساعة الحائط.
 */
export function addWorkingTime(start: Instant, durationMs: number, cal: WorkingCalendar): Date {
  const t0 = toMs(start);
  const duration = Math.max(0, durationMs);
  let remaining = duration;
  let date = riyadhDate(t0);
  for (let i = 0; i < MAX_SCAN_DAYS; i++, date = addCalendarDays(date, 1)) {
    for (const interval of dayIntervals(date, cal)) {
      if (interval.end <= t0) continue;
      const from = Math.max(interval.start, t0);
      const available = interval.end - from;
      if (remaining <= available) return new Date(from + remaining);
      remaining -= available;
    }
  }
  return new Date(t0 + duration);
}

/** يزيح البداية بمدة الإيقاف (بانتظار بيانات العميل): العدّاد يتوقف فتتأخر بدايته بقدرها، ثم يُطبَّق dueAt */
export function pauseAdjusted(at: Instant, pausedMs: number | null | undefined): Date {
  return new Date(toMs(at) + Math.max(0, pausedMs ?? 0));
}

/* ───────────── قاعدة المهل (القرار 10) ───────────── */

export const DEFAULT_OUTSIDE_HOURS_OFFSET_HOURS = 2;

export interface DueSettings extends WorkingCalendar {
  /** ساعات الدوام التي تُضاف بعد أول دوام تالٍ للموعد الواقع خارج الدوام — الافتراضي 2 */
  outside_hours_offset_hours?: number | null;
}

/**
 * موعد انتهاء المهلة: البداية + windowHours بساعة الحائط. إن وقع خارج الدوام (الجمعة، العطل، قبل
 * الدوام، بين الفترتين، بعد الإغلاق) ينتقل لأول دوام تالٍ + الإزاحة بوقت الدوام. الموعد عند لحظة
 * الإغلاق نفسها (12:00، 19:30) داخل الدوام.
 * أمثلة: الخميس 19:31 + 12 ← السبت 11:00. وموعد 12:30 بين الفترتين ← 18:00. وقبل 09:00 ← 11:00.
 */
export function dueAt(start: Instant, windowHours: number, settings: DueSettings): Date {
  const raw = toMs(start) + windowHours * HOUR_MS;
  if (insideHoursForDeadline(raw, settings)) return new Date(raw);
  const opening = nextOpening(raw, settings);
  if (!opening) return new Date(raw);
  const offset = settings.outside_hours_offset_hours ?? DEFAULT_OUTSIDE_HOURS_OFFSET_HOURS;
  return addWorkingTime(opening, Math.max(0, offset) * HOUR_MS, settings);
}

/* ───────────── أيام العمل والوعد ───────────── */

function workingDayKey(date: string, cal: WorkingCalendar): boolean {
  return dayIntervals(date, cal).length > 0;
}

/** أول يوم عمل بعد اليوم (لا يشمله) */
export function nextWorkingDay(day: Instant, cal: WorkingCalendar): string {
  const start = dayKeyOf(day);
  let date = start;
  for (let i = 0; i < MAX_SCAN_DAYS; i++) {
    date = addCalendarDays(date, 1);
    if (workingDayKey(date, cal)) return date;
  }
  return addCalendarDays(start, 1);
}

/** اليوم بعد عدد أيام عمل (0 = اليوم نفسه). تُتخطى أيام الإغلاق والعطل */
export function addWorkingDays(day: Instant, days: number, cal: WorkingCalendar): string {
  const start = dayKeyOf(day);
  const target = Math.max(0, Math.floor(days));
  let date = start;
  let counted = 0;
  for (let i = 0; counted < target; i++) {
    if (i > target + MAX_SCAN_DAYS) return addCalendarDays(start, target);
    date = addCalendarDays(date, 1);
    if (workingDayKey(date, cal)) counted++;
  }
  return date;
}

/** عدد أيام العمل بعد from حتى to شاملاً (0 إذا to لا يتجاوز from) — لـactual_days والأيام الباقية */
export function countWorkingDays(from: Instant, to: Instant, cal: WorkingCalendar): number {
  const end = dayKeyOf(to);
  let date = dayKeyOf(from);
  let count = 0;
  while (date < end) {
    date = addCalendarDays(date, 1);
    if (workingDayKey(date, cal)) count++;
  }
  return count;
}

/**
 * ساعة القطع = موعد استلام الناقل ناقص مدة التجهيز، والتجهيز يُطرح من ساعات الدوام لا من ساعة
 * الحائط: استلام 16:30 بتجهيز ساعة ← 11:30 (نصف ساعة من المسائية ونصف من الصباحية).
 * null إذا لم تتسع ساعات الدوام قبل الاستلام لمدة التجهيز في اليوم نفسه.
 */
export function cutoffTime(pickupTime: string, prepHours: number, hours: WorkingHoursInput): string | null {
  const pickup = clockToMinutes(pickupTime);
  if (prepHours <= 0) return minutesToClock(pickup);
  let remaining = prepHours * 60;
  const periods = toWorkingHours(hours)
    .periods.map((p) => ({ from: clockToMinutes(p.from), to: clockToMinutes(p.to) }))
    .filter((p) => p.to > p.from && p.from < pickup)
    .sort((a, b) => b.from - a.from);
  for (const p of periods) {
    const end = Math.min(p.to, pickup);
    const available = end - p.from;
    if (remaining <= available) return minutesToClock(end - remaining);
    remaining -= available;
  }
  return null;
}

/** ساعة القطع ليوم بعينه (بدوام موسمه) لحظةً، أو null ليوم بلا دوام أو بلا متسع */
export function cutoffAt(day: Instant, pickupTime: string, prepHours: number, cal: WorkingCalendar): Date | null {
  const date = dayKeyOf(day);
  if (!workingDayKey(date, cal)) return null;
  const clock = cutoffTime(pickupTime, prepHours, hoursOn(date, cal));
  return clock === null ? null : riyadhTime(date, clock);
}

/**
 * اليوم الذي يبدأ منه عدّ أيام الوعد (الملحق ب 10.11): يوم الدفع إن كان يوم عمل والدفع قبل ساعة
 * القطع، وإلا يوم العمل التالي. بلا ساعة قطع معروفة يُحسب الإغلاق آخر الدوام ساعةَ قطع.
 */
export function promiseStartDay(paidAt: Instant, cutoff: string | null | undefined, cal: WorkingCalendar): string {
  const t = toMs(paidAt);
  const date = riyadhDate(t);
  const intervals = dayIntervals(date, cal);
  if (intervals.length > 0) {
    const limit = cutoff ? riyadhTime(date, cutoff).getTime() : intervals[intervals.length - 1].end;
    if (t < limit) return date;
  }
  return nextWorkingDay(date, cal);
}

/** تاريخ الوعد «YYYY-MM-DD»: يوم بدء العدّ + الأيام أيامَ عمل. دفع الخميس بعد ساعة القطع يبدأ عدّه السبت */
export function promiseDate(paidAt: Instant, days: number, cutoff: string | null | undefined, cal: WorkingCalendar): string {
  return addWorkingDays(promiseStartDay(paidAt, cutoff, cal), days, cal);
}

/* ───────────── العرض: يوم وساعة بتوقيت الرياض ───────────── */

export const WEEKDAY_NAMES: readonly string[] = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
export const MONTH_NAMES: readonly string[] = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

/** «11:00» بنظام 24 ساعة وأرقام لاتينية، بتوقيت الرياض */
export function formatRiyadhClock(at: Instant): string {
  return minutesToClock(riyadhParts(at).minute);
}

/** «السبت 19 ديسمبر» من تاريخ «YYYY-MM-DD» أو لحظة */
export function formatRiyadhDay(day: Instant): string {
  const date = dayKeyOf(day);
  const [, month, d] = parseDateKey(date);
  return `${WEEKDAY_NAMES[weekdayOf(date)]} ${d} ${MONTH_NAMES[month - 1]}`;
}

/**
 * الموعد يوماً وساعة كما يراه العميل: «السبت 11:00» (نرد قبل السبت 11:00). إذا مُرّر now والموعد بعد
 * 6 أيام أو أكثر من يومه يُضاف التاريخ: «السبت 26 ديسمبر 11:00».
 */
export function formatRiyadhDayTime(at: Instant, now?: Instant): string {
  const parts = riyadhParts(at);
  const clock = minutesToClock(parts.minute);
  if (now !== undefined && countCalendarDays(riyadhDate(now), parts.date) >= 6) return `${formatRiyadhDay(parts.date)} ${clock}`;
  return `${WEEKDAY_NAMES[parts.weekday]} ${clock}`;
}

function countCalendarDays(from: string, to: string): number {
  return Math.round((riyadhDayStart(to).getTime() - riyadhDayStart(from).getTime()) / DAY_MS);
}
