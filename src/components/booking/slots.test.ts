import { describe, expect, it } from "vitest";
import { BOOKING_RULES } from "@/data/booking";
import { bookingWindowEnd, holidayDates, nextBookableSlot, riyadhWallClock, slotFull, slotKey } from "./slots";

const rules = BOOKING_RULES;

describe("riyadhWallClock", () => {
  it("حقول التاريخ المحلية = ساعة الحائط في الرياض مهما كانت منطقة الجهاز", () => {
    // 2026-12-17 21:30 UTC = الجمعة 18 ديسمبر 00:30 في الرياض
    const wall = riyadhWallClock("2026-12-17T21:30:00Z");
    expect([wall.getFullYear(), wall.getMonth() + 1, wall.getDate(), wall.getHours(), wall.getMinutes()]).toEqual([2026, 12, 18, 0, 30]);
    expect(wall.getDay()).toBe(5);
  });
});

describe("holidayDates", () => {
  it("تاريخ مفرد، ونص، وعطلة متصلة تُفرد أيامها بلا تكرار ومرتبة", () => {
    expect(
      holidayDates([
        { date: "2027-03-10", to: "2027-03-12", name: "عيد" },
        "2027-02-22",
        { date: "2027-03-11", name: "مكرر" },
        { date: "خطأ" },
      ]),
    ).toEqual(["2027-02-22", "2027-03-10", "2027-03-11", "2027-03-12"]);
    expect(holidayDates(null)).toEqual([]);
  });
});

describe("bookingWindowEnd", () => {
  it("اليوم + الأشهر، ويُقص لآخر الشهر", () => {
    expect(bookingWindowEnd("2026-12-18", 3)).toBe("2027-03-18");
    expect(bookingWindowEnd("2026-11-30", 3)).toBe("2027-02-28");
  });
});

describe("nextBookableSlot", () => {
  it("الحجز يبدأ من الغد: الخميس مساءً ← السبت 09:00 (الجمعة مغلق)", () => {
    // الخميس 17 ديسمبر 2026 19:31 بتوقيت الرياض
    expect(nextBookableSlot({ now: "2026-12-17T19:31", rules })).toEqual({ date: "2026-12-19", time: "09:00" });
  });

  it("السبت صباحاً ← الأحد 09:00، والعطلة تُتخطى", () => {
    expect(nextBookableSlot({ now: "2026-12-19T08:00", rules })).toEqual({ date: "2026-12-20", time: "09:00" });
    expect(nextBookableSlot({ now: "2026-12-19T08:00", rules, holidays: ["2026-12-20", "2026-12-21"] })).toEqual({ date: "2026-12-22", time: "09:00" });
  });

  it("حجز اليوم نفسه (min_lead_days = 0): أول موعد لم يمضِ، وبعد آخر موعد ينتقل لليوم التالي", () => {
    const sameDay = { ...rules, min_lead_days: 0 };
    expect(nextBookableSlot({ now: "2026-12-19T10:10", rules: sameDay })).toEqual({ date: "2026-12-19", time: "10:30" });
    expect(nextBookableSlot({ now: "2026-12-19T12:30", rules: sameDay })).toEqual({ date: "2026-12-19", time: "16:00" });
    expect(nextBookableSlot({ now: "2026-12-19T19:30", rules: sameDay })).toEqual({ date: "2026-12-20", time: "09:00" });
  });

  it("سعة المواعيد: الممتلئ لكل المجموعات يُتخطى في الرئيسية (any)، ولأي مجموعة مختارة في الحجز (all)", () => {
    const capacity = { alignment: 1, electrical: 2 };
    const load = {
      [slotKey("2026-12-20", "09:00")]: { alignment: 1, electrical: 2 },
      [slotKey("2026-12-20", "09:30")]: { alignment: 1, electrical: 1 },
    };
    const base = { now: "2026-12-19T08:00", rules, capacity, load, specialties: ["alignment", "electrical"] };
    expect(nextBookableSlot({ ...base, match: "any" })).toEqual({ date: "2026-12-20", time: "09:30" });
    expect(nextBookableSlot({ ...base, match: "all" })).toEqual({ date: "2026-12-20", time: "10:00" });
    // بلا سعة للمجموعة لا يمتلئ الموعد
    expect(nextBookableSlot({ ...base, capacity: { alignment: 1 }, match: "any" })).toEqual({ date: "2026-12-20", time: "09:00" });
    expect(slotFull("2026-12-20", "09:00", "electrical", { alignment: 1 }, load)).toBe(false);
    expect(slotFull("2026-12-20", "09:00", "alignment", capacity, load)).toBe(true);
  });

  it("بلا مواعيد في القواعد أو بنافذة كلها مغلقة: null", () => {
    expect(nextBookableSlot({ now: "2026-12-19T08:00", rules: { ...rules, periods: [] } })).toBeNull();
    expect(nextBookableSlot({ now: "2026-12-19T08:00", rules: { ...rules, closed_weekdays: [0, 1, 2, 3, 4, 5, 6] } })).toBeNull();
  });
});
