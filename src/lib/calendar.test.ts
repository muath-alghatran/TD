import { describe, expect, it } from "vitest";
import { BOOKING_RULES } from "@/data/booking";
import { addDays, addMonths, bookingWindow, dayHasSlots, dayState, monthGrid, periodSlots, weekdayHeaders, windowMonths } from "./calendar";

// الجمعة ٢٧ نوفمبر ٢٠٢٦، الساعة 10:15 صباحاً
const NOW = new Date(2026, 10, 27, 10, 15);

describe("تقويم الحجز", () => {
  it("رؤوس الأيام من السبت إلى الجمعة", () => {
    expect(weekdayHeaders(6).map((h) => h.name)).toEqual(["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"]);
  });

  it("كل أسبوع صف من سبعة، وأول يوم في عموده الصحيح", () => {
    const weeks = monthGrid(2026, 11, 6); // ديسمبر ٢٠٢٦ يبدأ الثلاثاء
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0].findIndex((d) => d !== null)).toBe(3); // سبت أحد اثنين ثلاثاء
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
  });

  it("نافذة الحجز ثلاثة أشهر من اليوم، والتنقل بين الشهر الحالي والثلاثة القادمة فقط", () => {
    const w = bookingWindow(NOW, 3);
    expect(w.end).toEqual(new Date(2027, 1, 27));
    expect(windowMonths(w)).toEqual([
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
      { year: 2027, month: 0 },
      { year: 2027, month: 1 },
    ]);
    expect(addMonths(new Date(2026, 10, 30), 3)).toEqual(new Date(2027, 1, 28));
  });

  it("الجمعة والأيام الماضية وما بعد الأشهر الثلاثة غير قابلة للاختيار", () => {
    const w = bookingWindow(NOW, 3);
    expect(dayState(new Date(2026, 10, 26), BOOKING_RULES, w)).toBe("past");
    expect(dayState(new Date(2026, 10, 28), BOOKING_RULES, w)).toBe("open"); // سبت
    expect(dayState(new Date(2026, 11, 4), BOOKING_RULES, w)).toBe("closed"); // جمعة قادمة
    expect(dayState(new Date(2027, 1, 27), BOOKING_RULES, w)).toBe("open"); // آخر يوم (سبت)
    expect(dayState(new Date(2027, 1, 28), BOOKING_RULES, w)).toBe("beyond");
  });

  it("الحجز يبدأ من الغد: يوم اليوم معطّل ولو كان يوم دوام وفيه وقت", () => {
    expect(BOOKING_RULES.min_lead_days).toBe(1);
    const thursdayMorning = new Date(2026, 10, 26, 8, 0); // خميس، قبل أول موعد
    const w = bookingWindow(thursdayMorning, 3);
    expect(dayState(thursdayMorning, BOOKING_RULES, w)).toBe("soon");
    expect(dayHasSlots(thursdayMorning, BOOKING_RULES, w, thursdayMorning)).toBe(false);
    // الغد جمعة (مغلق)، فأول يوم يُحجز السبت
    expect(dayState(addDays(thursdayMorning, 1), BOOKING_RULES, w)).toBe("closed");
    expect(dayHasSlots(addDays(thursdayMorning, 2), BOOKING_RULES, w, thursdayMorning)).toBe(true);
  });

  it("لو سمح المالك بحجز اليوم (min_lead_days = 0) يرجع يوم اليوم متاحاً بمواعيده الباقية", () => {
    const sameDayRules = { ...BOOKING_RULES, min_lead_days: 0 };
    const thursday = new Date(2026, 10, 26, 10, 15);
    const w = bookingWindow(thursday, 3);
    expect(dayState(thursday, sameDayRules, w)).toBe("open");
    expect(dayHasSlots(thursday, sameDayRules, w, thursday)).toBe(true);
    const late = new Date(2026, 10, 26, 20, 0);
    expect(dayHasSlots(late, sameDayRules, bookingWindow(late, 3), late)).toBe(false);
  });

  it("المواعيد كل نصف ساعة وآخرها 7:30 م، والماضي منها في يوم اليوم معطّل", () => {
    const thursday = new Date(2026, 10, 26, 10, 15);
    const morning = periodSlots(BOOKING_RULES.periods[0], thursday, thursday);
    expect(morning.map((s) => s.time)).toEqual(["09:00", "09:30", "10:00", "10:30", "11:00", "11:30"]);
    expect(morning.filter((s) => s.past).map((s) => s.time)).toEqual(["09:00", "09:30", "10:00"]);
    expect(BOOKING_RULES.periods[1].slots.at(-1)).toBe("19:30");
    // يوم قادم: لا شيء ماضٍ
    expect(periodSlots(BOOKING_RULES.periods[0], new Date(2026, 10, 28), thursday).some((s) => s.past)).toBe(false);
  });
});
