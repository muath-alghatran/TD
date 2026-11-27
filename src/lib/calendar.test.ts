import { describe, expect, it } from "vitest";
import { BOOKING_RULES } from "@/data/booking";
import { addMonths, bookingWindow, dayHasSlots, dayState, monthGrid, periodSlots, weekdayHeaders, windowMonths } from "./calendar";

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
    expect(dayState(new Date(2026, 10, 27), BOOKING_RULES, w)).toBe("closed"); // جمعة
    expect(dayState(new Date(2026, 10, 26), BOOKING_RULES, w)).toBe("past");
    expect(dayState(new Date(2026, 10, 28), BOOKING_RULES, w)).toBe("open"); // سبت
    expect(dayState(new Date(2027, 1, 27), BOOKING_RULES, w)).toBe("open"); // آخر يوم (سبت)
    expect(dayState(new Date(2027, 1, 28), BOOKING_RULES, w)).toBe("beyond");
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

  it("يوم اليوم بعد آخر موعد ما فيه حجز", () => {
    const lateThursday = new Date(2026, 10, 26, 20, 0);
    const w = bookingWindow(lateThursday, 3);
    expect(dayHasSlots(new Date(2026, 10, 26), BOOKING_RULES, w, lateThursday)).toBe(false);
    expect(dayHasSlots(new Date(2026, 10, 28), BOOKING_RULES, w, lateThursday)).toBe(true);
  });
});
