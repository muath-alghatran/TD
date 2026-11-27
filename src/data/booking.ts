/**
 * جدول booking_rules — قواعد الحجز في /booking (صف واحد).
 * كل الأيام عدا الجمعة، بفترتين: صباحية 9:00 إلى 12:00 ومسائية 16:00 إلى 19:30.
 * مواعيد الوصول كل نصف ساعة داخل الفترتين، وآخر موعد 7:30 م (الخطوة 4، ومسجّل في docs/decisions.md).
 * نافذة الحجز ثلاثة أشهر من اليوم.
 */

export interface BookingPeriodRow {
  key: "morning" | "evening";
  name: string;
  from: string;
  to: string;
  /** مواعيد الوصول «HH:MM» بنظام ٢٤ ساعة */
  slots: string[];
}

export interface BookingRulesRow {
  /** أيام لا يُحجز فيها: 5 = الجمعة (ترقيم getDay) */
  closed_weekdays: number[];
  /** أول أيام الأسبوع في التقويم: 6 = السبت */
  week_starts_on: number;
  /** كم شهراً قادماً يُسمح بالحجز فيه، من اليوم */
  window_months: number;
  periods: BookingPeriodRow[];
}

export const BOOKING_RULES: BookingRulesRow = {
  closed_weekdays: [5],
  week_starts_on: 6,
  window_months: 3,
  periods: [
    {
      key: "morning",
      name: "الفترة الصباحية",
      from: "09:00",
      to: "12:00",
      slots: ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30"],
    },
    {
      key: "evening",
      name: "الفترة المسائية",
      from: "16:00",
      to: "19:30",
      slots: ["16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00", "19:30"],
    },
  ],
};
