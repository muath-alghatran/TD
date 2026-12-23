/**
 * مواعيد الحجز بتوقيت الرياض — دوال صافية آمنة للمتصفح والخادم، يستعملها تقويم الحجز وسطر «المركز الآن»
 * في الرئيسية (برومت v3.0 §4.6.2): أيام العطل من الإعدادات، وساعة الحائط في الرياض لتقويم يحسب بحقول
 * التاريخ المحلية، وأقرب موعد يُحجز بقواعد الحجز نفسها التي تتحقق منها القاعدة عند الإرسال (submit_order):
 * أول يوم بعد min_lead_days، بلا أيام الإغلاق ولا العطل، داخل نافذة الأشهر، وبسعة المواعيد لكل مجموعة
 * خدمة إن مُرّر عدد الحجوزات (load).
 */
import type { BookingRulesRow } from "@/data/booking";
import type { Instant } from "@/lib/domain/types";
import { addCalendarDays, clockToMinutes, riyadhParts, weekdayOf, type HolidayInput } from "@/lib/domain/working-hours";

/** أقصى أيام تُفرد من عطلة متصلة واحدة (حماية من إدخال خاطئ) */
const MAX_HOLIDAY_SPAN_DAYS = 366;

/**
 * لحظة ← تاريخ محلي حقوله (السنة والشهر واليوم والساعة والدقيقة) ساعة الحائط في الرياض. تقويم الحجز
 * (src/lib/calendar.ts) يقرأ الحقول المحلية، فيبقى «اليوم» و«الغد» بتوقيت المركز ولو كان جهاز العميل
 * على توقيت آخر — وهو ما تتحقق منه القاعدة (riyadh_date).
 */
export function riyadhWallClock(at: Instant): Date {
  const p = riyadhParts(at);
  return new Date(p.year, p.month - 1, p.day, Math.floor(p.minute / 60), p.minute % 60, 0, 0);
}

/** أيام العطل «YYYY-MM-DD» من إعداد holidays: العطلة المتصلة (date إلى to) تُفرد أيامها، بلا تكرار ومرتبة */
export function holidayDates(holidays: readonly HolidayInput[] | null | undefined): string[] {
  const days = new Set<string>();
  for (const entry of holidays ?? []) {
    const from = typeof entry === "string" ? entry : entry.date;
    const to = typeof entry === "string" ? null : (entry.to ?? null);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) continue;
    const last = to && /^\d{4}-\d{2}-\d{2}$/.test(to) && to > from ? to : from;
    let day = from;
    for (let i = 0; i < MAX_HOLIDAY_SPAN_DAYS && day <= last; i++, day = addCalendarDays(day, 1)) days.add(day);
  }
  return [...days].sort();
}

/** سعة الموعد الواحد لكل مجموعة خدمة (إعداد slot_capacity): بلا مفتاح = بلا حد */
export type SlotCapacity = Readonly<Partial<Record<string, number>>>;

/** عدد الحجوزات القائمة لكل موعد ومجموعة: المفتاح «YYYY-MM-DD HH:MM» */
export type SlotLoad = Readonly<Record<string, Readonly<Partial<Record<string, number>>>>>;

export function slotKey(date: string, time: string): string {
  return `${date} ${time}`;
}

/** الموعد ممتلئ لمجموعة الخدمة: حجوزاته بلغت سعتها. بلا سعة للمجموعة لا يمتلئ */
export function slotFull(date: string, time: string, specialty: string, capacity: SlotCapacity | null | undefined, load: SlotLoad | null | undefined): boolean {
  const cap = capacity?.[specialty];
  if (cap === undefined || cap === null) return false;
  return (load?.[slotKey(date, time)]?.[specialty] ?? 0) >= cap;
}

export interface BookableSlot {
  /** «YYYY-MM-DD» بتوقيت الرياض */
  date: string;
  /** «HH:MM» */
  time: string;
}

export interface NextSlotInput {
  now: Instant;
  rules: Pick<BookingRulesRow, "closed_weekdays" | "window_months" | "min_lead_days" | "periods">;
  /** أيام العطل «YYYY-MM-DD» (holidayDates) */
  holidays?: readonly string[] | null;
  capacity?: SlotCapacity | null;
  load?: SlotLoad | null;
  /**
   * مجموعات الخدمة التي يُسأل عن سعتها. مع match «all» (الحجز: كل مجموعات الخدمات المختارة لازم لها
   * مكان، كما تتحقق القاعدة) ومع «any» (الرئيسية: يكفي مكان لمجموعة واحدة). بلا مجموعات لا تُحسب السعة.
   */
  specialties?: readonly string[] | null;
  match?: "all" | "any";
}

/** آخر يوم في نافذة الحجز: اليوم + الأشهر، واليوم الذي لا يوجد في الشهر يُقص لآخره (31 ← 28) */
export function bookingWindowEnd(today: string, months: number): string {
  const [y, m, d] = today.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${String(target.getUTCFullYear()).padStart(4, "0")}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * أقرب موعد يُحجز الآن، أو null إن لم يبقَ موعد في النافذة. اليوم نفسه (min_lead_days = 0) تُتخطى
 * مواعيده التي مضت، والموعد الممتلئ يُتخطى حسب السعة.
 */
export function nextBookableSlot(input: NextSlotInput): BookableSlot | null {
  const now = riyadhParts(input.now);
  const { rules } = input;
  const holidays = new Set(input.holidays ?? []);
  const groups = input.specialties ?? [];
  const times = rules.periods
    .flatMap((p) => p.slots)
    .filter((t, i, all) => all.indexOf(t) === i)
    .sort((a, b) => clockToMinutes(a) - clockToMinutes(b));
  if (times.length === 0) return null;

  const last = bookingWindowEnd(now.date, Math.max(0, rules.window_months));
  let date = addCalendarDays(now.date, Math.max(0, rules.min_lead_days));
  for (; date <= last; date = addCalendarDays(date, 1)) {
    if (rules.closed_weekdays.includes(weekdayOf(date)) || holidays.has(date)) continue;
    for (const time of times) {
      if (date === now.date && clockToMinutes(time) <= now.minute) continue;
      if (groups.length > 0) {
        const full = groups.map((g) => slotFull(date, time, g, input.capacity, input.load));
        if (input.match === "any" ? full.every(Boolean) : full.some(Boolean)) continue;
      }
      return { date, time };
    }
  }
  return null;
}
