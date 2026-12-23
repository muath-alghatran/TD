import { describe, expect, it } from "vitest";
import {
  addCalendarDays,
  addWorkingDays,
  addWorkingTime,
  centreStatus,
  clockToMinutes,
  countWorkingDays,
  cutoffAt,
  cutoffTime,
  DEFAULT_CALENDAR,
  DEFAULT_WORKING_HOURS,
  dueAt,
  formatRiyadhClock,
  formatRiyadhDay,
  formatRiyadhDayTime,
  holidayOn,
  HOUR_MS,
  hoursOn,
  isDateKey,
  isOpen,
  isWorkingDay,
  minutesToClock,
  nextOpening,
  nextWorkingDay,
  openingIntervals,
  pauseAdjusted,
  promiseDate,
  promiseStartDay,
  riyadhDate,
  riyadhDayStart,
  riyadhParts,
  riyadhTime,
  toMs,
  toWorkingHours,
  weekdayOf,
  type DueSettings,
  type WorkingCalendar,
} from "./working-hours";

/** لحظة بتوقيت الرياض بإزاحة صريحة: «2026-12-17T19:31» ← 16:31Z */
const at = (local: string) => new Date(`${local}:00+03:00`);
/** النتيجة بتوقيت الرياض «YYYY-MM-DD HH:MM» للمقارنة */
const local = (d: Date) => `${riyadhDate(d)} ${formatRiyadhClock(d)}`;

const SETTINGS: DueSettings = { ...DEFAULT_CALENDAR, outside_hours_offset_hours: 2 };

// ديسمبر 2026: الأربعاء 16، الخميس 17، الجمعة 18، السبت 19، الأحد 20
describe("التوقيت: الرياض UTC+3 بلا اعتماد على منطقة الجهاز", () => {
  it("أجزاء اللحظة بتوقيت الرياض", () => {
    const p = riyadhParts("2026-12-17T16:31:00Z");
    expect(p).toEqual({ date: "2026-12-17", year: 2026, month: 12, day: 17, weekday: 4, minute: 19 * 60 + 31 });
  });

  it("منتصف الليل في الرياض = 21:00Z من اليوم السابق", () => {
    expect(riyadhDayStart("2026-12-18").toISOString()).toBe("2026-12-17T21:00:00.000Z");
    expect(riyadhDate("2026-12-17T20:59:59Z")).toBe("2026-12-17");
    expect(riyadhDate("2026-12-17T21:00:00Z")).toBe("2026-12-18");
  });

  it("النص بلا منطقة زمنية يُقرأ بتوقيت الرياض لا بمنطقة الجهاز", () => {
    expect(toMs("2026-12-17T19:31")).toBe(Date.parse("2026-12-17T16:31:00Z"));
    expect(toMs("2026-12-17 19:31:05.5")).toBe(Date.parse("2026-12-17T16:31:05.500Z"));
    expect(toMs("2026-12-17")).toBe(Date.parse("2026-12-16T21:00:00Z"));
    expect(toMs("2026-12-17T16:31:00+00:00")).toBe(Date.parse("2026-12-17T16:31:00Z"));
    expect(() => toMs("أمس")).toThrow(RangeError);
  });

  it("صيغ Postgres وPostgREST للوقت", () => {
    expect(toMs("2026-12-17T16:31:00.123456+00:00")).toBe(Date.parse("2026-12-17T16:31:00.123Z"));
    expect(toMs("2026-12-17 16:31:00.123456+00")).toBe(Date.parse("2026-12-17T16:31:00.123Z"));
    expect(toMs("2026-12-17 19:31:00+03")).toBe(Date.parse("2026-12-17T16:31:00Z"));
    expect(toMs(Date.parse("2026-12-17T16:31:00Z"))).toBe(Date.parse("2026-12-17T16:31:00Z"));
  });

  it("لحظة من تاريخ وساعة", () => {
    expect(riyadhTime("2026-12-19", "11:00").toISOString()).toBe("2026-12-19T08:00:00.000Z");
    expect(riyadhTime("2026-12-19", 690).toISOString()).toBe("2026-12-19T08:30:00.000Z");
  });

  it("التواريخ: الإضافة ويوم الأسبوع والتحقق", () => {
    expect(addCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addCalendarDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(weekdayOf("2026-12-18")).toBe(5);
    expect(isDateKey("2026-02-30")).toBe(false);
    expect(isDateKey("2026-12-17")).toBe(true);
    expect(() => addCalendarDays("2026-13-01", 1)).toThrow(RangeError);
  });

  it("الساعات: «HH:MM» ودقائق", () => {
    expect(clockToMinutes("16:30")).toBe(990);
    expect(clockToMinutes("9:05")).toBe(545);
    expect(minutesToClock(690)).toBe("11:30");
    expect(() => clockToMinutes("25:00")).toThrow(RangeError);
    expect(() => clockToMinutes("ص")).toThrow(RangeError);
  });
});

describe("الدوام: الافتراضي من src/data/site.ts", () => {
  it("الجمعة مغلق وفترتان", () => {
    expect(DEFAULT_WORKING_HOURS).toEqual({
      closed_weekdays: [5],
      periods: [
        { from: "09:00", to: "12:00" },
        { from: "16:00", to: "19:30" },
      ],
    });
  });

  it("يقبل شكل جدول site (opening_periods)", () => {
    expect(toWorkingHours({ closed_weekdays: [5], opening_periods: [{ from: "08:00", to: "13:00" }] })).toEqual({
      closed_weekdays: [5],
      periods: [{ from: "08:00", to: "13:00" }],
    });
  });

  it("مفتوح ومغلق: بداية الفترة مفتوح ونهايتها مغلق", () => {
    expect(isOpen(at("2026-12-17T09:00"), DEFAULT_CALENDAR)).toBe(true);
    expect(isOpen(at("2026-12-17T11:59"), DEFAULT_CALENDAR)).toBe(true);
    expect(isOpen(at("2026-12-17T12:00"), DEFAULT_CALENDAR)).toBe(false);
    expect(isOpen(at("2026-12-17T14:00"), DEFAULT_CALENDAR)).toBe(false);
    expect(isOpen(at("2026-12-17T19:29"), DEFAULT_CALENDAR)).toBe(true);
    expect(isOpen(at("2026-12-17T19:30"), DEFAULT_CALENDAR)).toBe(false);
    expect(isOpen(at("2026-12-18T10:00"), DEFAULT_CALENDAR)).toBe(false); // الجمعة
  });

  it("أيام العمل: الجمعة والعطلة ليست أيام عمل", () => {
    const cal: WorkingCalendar = { ...DEFAULT_CALENDAR, holidays: [{ date: "2026-12-19", name: "عطلة" }] };
    expect(isWorkingDay("2026-12-17", cal)).toBe(true);
    expect(isWorkingDay("2026-12-18", cal)).toBe(false);
    expect(isWorkingDay("2026-12-19", cal)).toBe(false);
    expect(isWorkingDay(at("2026-12-20T23:00"), cal)).toBe(true);
  });

  it("العطلة المتصلة بتاريخين، والعطلة نصاً", () => {
    const cal: WorkingCalendar = { ...DEFAULT_CALENDAR, holidays: [{ date: "2027-03-20", to: "2027-03-23", name: "عيد الفطر" }, "2027-09-23"] };
    expect(holidayOn("2027-03-22", cal)?.name).toBe("عيد الفطر");
    expect(holidayOn("2027-03-24", cal)).toBeNull();
    expect(holidayOn("2027-09-23", cal)).toEqual({ date: "2027-09-23" });
  });

  it("الموسم بدوامه المختلف (رمضان)", () => {
    const cal: WorkingCalendar = {
      ...DEFAULT_CALENDAR,
      seasons: [{ from: "2027-02-08", to: "2027-03-09", name: "رمضان", hours: { closed_weekdays: [5], periods: [{ from: "21:00", to: "23:59" }] } }],
    };
    expect(hoursOn("2027-02-10", cal).periods).toEqual([{ from: "21:00", to: "23:59" }]);
    expect(hoursOn("2027-03-10", cal).periods).toEqual(DEFAULT_WORKING_HOURS.periods);
    expect(isOpen(at("2027-02-10T10:00"), cal)).toBe(false);
    expect(isOpen(at("2027-02-10T22:00"), cal)).toBe(true);
  });

  it("«المركز الآن»: مفتوح حتى نهاية الفترة، أو مغلق ويفتح بالفترة التالية", () => {
    expect(centreStatus(at("2026-12-17T10:00"), DEFAULT_CALENDAR)).toEqual({
      open: true,
      closes_at: at("2026-12-17T12:00"),
      opens_at: null,
    });
    expect(centreStatus(at("2026-12-17T20:00"), DEFAULT_CALENDAR)).toEqual({
      open: false,
      closes_at: null,
      opens_at: at("2026-12-19T09:00"),
    });
    expect(openingIntervals("2026-12-17", DEFAULT_CALENDAR)).toEqual([
      { start: at("2026-12-17T09:00"), end: at("2026-12-17T12:00") },
      { start: at("2026-12-17T16:00"), end: at("2026-12-17T19:30") },
    ]);
    expect(openingIntervals("2026-12-18", DEFAULT_CALENDAR)).toEqual([]);
  });

  it("أول لحظة مفتوحة: اللحظة نفسها إن كان مفتوحاً", () => {
    expect(nextOpening(at("2026-12-17T10:15"), DEFAULT_CALENDAR)).toEqual(at("2026-12-17T10:15"));
    expect(nextOpening(at("2026-12-17T12:00"), DEFAULT_CALENDAR)).toEqual(at("2026-12-17T16:00"));
    expect(nextOpening(at("2026-12-17T19:30"), DEFAULT_CALENDAR)).toEqual(at("2026-12-19T09:00"));
    expect(nextOpening(at("2026-12-17T10:00"), { hours: { closed_weekdays: [0, 1, 2, 3, 4, 5, 6], periods: [] } })).toBeNull();
  });
});

describe("dueAt — القرار 10: البداية + 12 ساعة، وخارج الدوام أول دوام تالٍ + ساعتين", () => {
  it("طلب الخميس 19:31 ← «نرد قبل السبت 11:00»", () => {
    const due = dueAt(at("2026-12-17T19:31"), 12, SETTINGS);
    expect(local(due)).toBe("2026-12-19 11:00");
    expect(formatRiyadhDayTime(due)).toBe("السبت 11:00");
  });

  it("رابط دفع أُرسل الخميس 19:00 ينتهي السبت 11:00", () => {
    expect(local(dueAt(at("2026-12-17T19:00"), 12, SETTINGS))).toBe("2026-12-19 11:00");
  });

  it("الموعد داخل الدوام يبقى كما هو", () => {
    expect(local(dueAt(at("2026-12-19T22:00"), 12, SETTINGS))).toBe("2026-12-20 10:00");
    expect(local(dueAt(at("2026-12-20T05:00"), 12, SETTINGS))).toBe("2026-12-20 17:00");
  });

  it("الموعد في 12:30 بين الفترتين ← 18:00", () => {
    expect(local(dueAt(at("2026-12-20T00:30"), 12, SETTINGS))).toBe("2026-12-20 18:00");
  });

  it("الموعد قبل 09:00 ← 11:00", () => {
    expect(local(dueAt(at("2026-12-19T20:00"), 12, SETTINGS))).toBe("2026-12-20 11:00");
    expect(local(dueAt(at("2026-12-19T20:59"), 12, SETTINGS))).toBe("2026-12-20 11:00");
  });

  it("الموعد عند منتصف الليل ← 11:00 من اليوم نفسه", () => {
    expect(local(dueAt(at("2026-12-20T12:00"), 12, SETTINGS))).toBe("2026-12-21 11:00");
  });

  it("الموعد بعد الإغلاق ← اليوم التالي 11:00", () => {
    expect(local(dueAt(at("2026-12-20T07:45"), 12, SETTINGS))).toBe("2026-12-21 11:00");
  });

  it("الموعد عند لحظة الإغلاق نفسها داخل الدوام", () => {
    expect(local(dueAt(at("2026-12-20T00:00"), 12, SETTINGS))).toBe("2026-12-20 12:00");
    expect(local(dueAt(at("2026-12-20T07:30"), 12, SETTINGS))).toBe("2026-12-20 19:30");
    expect(local(dueAt(at("2026-12-20T07:31"), 12, SETTINGS))).toBe("2026-12-21 11:00");
  });

  it("الموعد يوم الجمعة نهاراً ← السبت 11:00", () => {
    expect(local(dueAt(at("2026-12-18T00:00"), 12, SETTINGS))).toBe("2026-12-19 11:00");
  });

  it("عطلة متصلة بالجمعة: الخميس 19:31 والسبت عطلة ← الأحد 11:00", () => {
    const cal: DueSettings = { ...SETTINGS, holidays: [{ date: "2026-12-19", name: "عطلة" }] };
    expect(local(dueAt(at("2026-12-17T19:31"), 12, cal))).toBe("2026-12-20 11:00");
  });

  it("عطلة متصلة بعدة أيام", () => {
    const cal: DueSettings = { ...SETTINGS, holidays: [{ date: "2026-12-19", to: "2026-12-22", name: "عيد" }] };
    expect(local(dueAt(at("2026-12-17T19:31"), 12, cal))).toBe("2026-12-23 11:00");
  });

  it("الإزاحة من الإعدادات، وصفر يعني أول دوام", () => {
    expect(local(dueAt(at("2026-12-17T19:31"), 12, { ...SETTINGS, outside_hours_offset_hours: 0 }))).toBe("2026-12-19 09:00");
    expect(local(dueAt(at("2026-12-17T19:31"), 12, { ...SETTINGS, outside_hours_offset_hours: 4 }))).toBe("2026-12-19 17:00");
    expect(local(dueAt(at("2026-12-17T19:31"), 12, { ...DEFAULT_CALENDAR }))).toBe("2026-12-19 11:00");
  });

  it("الإزاحة بوقت الدوام: تعبر ما بين الفترتين", () => {
    const short: DueSettings = { hours: { closed_weekdays: [5], periods: [{ from: "09:00", to: "10:00" }, { from: "16:00", to: "19:30" }] } };
    expect(local(dueAt(at("2026-12-17T19:31"), 12, short))).toBe("2026-12-19 17:00");
  });

  it("مهلة بغير 12 ساعة", () => {
    expect(local(dueAt(at("2026-12-20T09:30"), 2, SETTINGS))).toBe("2026-12-20 11:30");
    expect(local(dueAt(at("2026-12-20T11:00"), 2, SETTINGS))).toBe("2026-12-20 18:00");
  });

  it("إعداد بلا دوام يرجع لساعة الحائط ولا يتوقف", () => {
    const none: DueSettings = { hours: { closed_weekdays: [0, 1, 2, 3, 4, 5, 6], periods: [] } };
    expect(dueAt(at("2026-12-17T19:31"), 12, none)).toEqual(new Date(at("2026-12-17T19:31").getTime() + 12 * HOUR_MS));
  });

  it("الإيقاف يزيح البداية بقدره ثم تُطبَّق القاعدة", () => {
    expect(pauseAdjusted(at("2026-12-20T00:30"), 30 * 60_000)).toEqual(at("2026-12-20T01:00"));
    expect(pauseAdjusted(at("2026-12-20T00:30"), null)).toEqual(at("2026-12-20T00:30"));
    expect(pauseAdjusted(at("2026-12-20T00:30"), -5)).toEqual(at("2026-12-20T00:30"));
    expect(local(dueAt(pauseAdjusted(at("2026-12-19T22:00"), 3 * HOUR_MS), 12, SETTINGS))).toBe("2026-12-20 18:00");
  });
});

describe("addWorkingTime — وقت دوام", () => {
  it("داخل الفترة", () => {
    expect(local(addWorkingTime(at("2026-12-17T09:30"), HOUR_MS, DEFAULT_CALENDAR))).toBe("2026-12-17 10:30");
  });

  it("ينتهي عند نهاية الفترة تماماً ولا يقفز للتالية", () => {
    expect(local(addWorkingTime(at("2026-12-17T09:00"), 3 * HOUR_MS, DEFAULT_CALENDAR))).toBe("2026-12-17 12:00");
  });

  it("يعبر ما بين الفترتين والجمعة", () => {
    expect(local(addWorkingTime(at("2026-12-17T11:00"), 2 * HOUR_MS, DEFAULT_CALENDAR))).toBe("2026-12-17 17:00");
    expect(local(addWorkingTime(at("2026-12-17T19:00"), HOUR_MS, DEFAULT_CALENDAR))).toBe("2026-12-19 09:30");
  });

  it("من خارج الدوام يبدأ من أول دوام، والصفر = أول لحظة عمل", () => {
    expect(local(addWorkingTime(at("2026-12-18T08:00"), 0, DEFAULT_CALENDAR))).toBe("2026-12-19 09:00");
    expect(local(addWorkingTime(at("2026-12-17T10:00"), 0, DEFAULT_CALENDAR))).toBe("2026-12-17 10:00");
  });

  it("الفترات المتداخلة تُدمج فلا يُحسب الوقت مرتين", () => {
    const cal: WorkingCalendar = { hours: { closed_weekdays: [], periods: [{ from: "09:00", to: "12:00" }, { from: "11:00", to: "13:00" }] } };
    expect(local(addWorkingTime(at("2026-12-17T09:00"), 4 * HOUR_MS, cal))).toBe("2026-12-17 13:00");
  });
});

describe("أيام العمل", () => {
  it("إضافة أيام عمل تتخطى الجمعة والعطل", () => {
    expect(addWorkingDays("2026-12-17", 0, DEFAULT_CALENDAR)).toBe("2026-12-17");
    expect(addWorkingDays("2026-12-17", 1, DEFAULT_CALENDAR)).toBe("2026-12-19");
    expect(addWorkingDays("2026-12-17", 3, DEFAULT_CALENDAR)).toBe("2026-12-21");
    const cal: WorkingCalendar = { ...DEFAULT_CALENDAR, holidays: ["2026-12-20"] };
    expect(addWorkingDays("2026-12-17", 3, cal)).toBe("2026-12-22");
  });

  it("تقبل لحظة فتأخذ يومها بتوقيت الرياض", () => {
    // 22:30Z يوم 16 = 01:30 الخميس 17 في الرياض
    expect(addWorkingDays("2026-12-16T22:30:00Z", 1, DEFAULT_CALENDAR)).toBe("2026-12-19");
  });

  it("يوم العمل التالي", () => {
    expect(nextWorkingDay("2026-12-17", DEFAULT_CALENDAR)).toBe("2026-12-19");
    expect(nextWorkingDay("2026-12-19", DEFAULT_CALENDAR)).toBe("2026-12-20");
  });

  it("عدّ أيام العمل بعد البداية حتى النهاية شاملاً", () => {
    expect(countWorkingDays("2026-12-17", "2026-12-17", DEFAULT_CALENDAR)).toBe(0);
    expect(countWorkingDays("2026-12-17", "2026-12-18", DEFAULT_CALENDAR)).toBe(0);
    expect(countWorkingDays("2026-12-17", "2026-12-19", DEFAULT_CALENDAR)).toBe(1);
    expect(countWorkingDays("2026-12-17", "2026-12-24", DEFAULT_CALENDAR)).toBe(6);
    expect(countWorkingDays("2026-12-24", "2026-12-17", DEFAULT_CALENDAR)).toBe(0);
  });

  it("إعداد بلا أيام عمل لا يعلق", () => {
    const none: WorkingCalendar = { hours: { closed_weekdays: [0, 1, 2, 3, 4, 5, 6], periods: [{ from: "09:00", to: "12:00" }] } };
    expect(addWorkingDays("2026-12-17", 2, none)).toBe("2026-12-19");
  });
});

describe("ساعة القطع — التجهيز يُطرح من ساعات الدوام", () => {
  it("استلام 16:30 بتجهيز ساعة = 11:30", () => {
    expect(cutoffTime("16:30", 1, DEFAULT_WORKING_HOURS)).toBe("11:30");
  });

  it("داخل الفترة نفسها", () => {
    expect(cutoffTime("18:00", 1, DEFAULT_WORKING_HOURS)).toBe("17:00");
    expect(cutoffTime("11:00", 1.5, DEFAULT_WORKING_HOURS)).toBe("09:30");
  });

  it("التجهيز يستهلك المسائية كلها فتصير بداية الفترة", () => {
    expect(cutoffTime("16:30", 0.5, DEFAULT_WORKING_HOURS)).toBe("16:00");
  });

  it("استلام بعد الإغلاق يُحسب من آخر الدوام", () => {
    expect(cutoffTime("20:00", 1, DEFAULT_WORKING_HOURS)).toBe("18:30");
    expect(cutoffTime("14:00", 1, DEFAULT_WORKING_HOURS)).toBe("11:00");
  });

  it("بلا تجهيز = موعد الاستلام، وبلا متسع = null", () => {
    expect(cutoffTime("16:30", 0, DEFAULT_WORKING_HOURS)).toBe("16:30");
    expect(cutoffTime("10:00", 2, DEFAULT_WORKING_HOURS)).toBeNull();
  });

  it("ليوم بعينه: الجمعة بلا ساعة قطع", () => {
    expect(cutoffAt("2026-12-17", "16:30", 1, DEFAULT_CALENDAR)).toEqual(at("2026-12-17T11:30"));
    expect(cutoffAt("2026-12-18", "16:30", 1, DEFAULT_CALENDAR)).toBeNull();
  });
});

describe("الوعد بأيام العمل من الدفع (الملحق ب 10.11)", () => {
  it("دفع الخميس بعد ساعة القطع يبدأ عدّ أيامه السبت", () => {
    expect(promiseStartDay(at("2026-12-17T12:00"), "11:30", DEFAULT_CALENDAR)).toBe("2026-12-19");
    expect(promiseDate(at("2026-12-17T12:00"), 3, "11:30", DEFAULT_CALENDAR)).toBe("2026-12-22");
  });

  it("دفع الخميس قبل ساعة القطع يبدأ الخميس", () => {
    expect(promiseStartDay(at("2026-12-17T11:29"), "11:30", DEFAULT_CALENDAR)).toBe("2026-12-17");
    expect(promiseDate(at("2026-12-17T11:29"), 3, "11:30", DEFAULT_CALENDAR)).toBe("2026-12-21");
  });

  it("الدفع عند ساعة القطع تماماً بعدها", () => {
    expect(promiseStartDay(at("2026-12-17T11:30"), "11:30", DEFAULT_CALENDAR)).toBe("2026-12-19");
  });

  it("الدفع في الجمعة أو عطلة يبدأ يوم العمل التالي", () => {
    expect(promiseStartDay(at("2026-12-18T10:00"), "11:30", DEFAULT_CALENDAR)).toBe("2026-12-19");
    const cal: WorkingCalendar = { ...DEFAULT_CALENDAR, holidays: ["2026-12-19"] };
    expect(promiseStartDay(at("2026-12-18T10:00"), "11:30", cal)).toBe("2026-12-20");
  });

  it("الدفع بعد منتصف الليل قبل الدوام يحسب اليوم نفسه", () => {
    expect(promiseStartDay(at("2026-12-20T02:00"), "11:30", DEFAULT_CALENDAR)).toBe("2026-12-20");
  });

  it("بلا ساعة قطع: الإغلاق آخر الدوام هو الحد", () => {
    expect(promiseStartDay(at("2026-12-17T19:29"), null, DEFAULT_CALENDAR)).toBe("2026-12-17");
    expect(promiseStartDay(at("2026-12-17T19:30"), null, DEFAULT_CALENDAR)).toBe("2026-12-19");
  });
});

describe("العرض بتوقيت الرياض", () => {
  it("يوم وساعة بأرقام لاتينية", () => {
    expect(formatRiyadhClock(at("2026-12-17T07:05"))).toBe("07:05");
    expect(formatRiyadhDay("2026-12-19")).toBe("السبت 19 ديسمبر");
    expect(formatRiyadhDayTime(at("2026-12-20T18:00"))).toBe("الأحد 18:00");
  });

  it("الموعد البعيد يُكتب بتاريخه", () => {
    expect(formatRiyadhDayTime(at("2026-12-26T11:00"), at("2026-12-17T19:31"))).toBe("السبت 26 ديسمبر 11:00");
    expect(formatRiyadhDayTime(at("2026-12-19T11:00"), at("2026-12-17T19:31"))).toBe("السبت 11:00");
  });
});
