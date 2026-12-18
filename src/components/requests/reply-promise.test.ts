import { describe, expect, it } from "vitest";
import { DEFAULT_DEADLINE_SETTINGS } from "@/lib/domain/deadlines";
import { deadlineSettingsFrom, hoursPhrase, replyDueLabel, replyDueText, replyRuleText } from "./reply-promise";

/** الإعدادات الأولى كما في القاعدة: كل الأيام عدا الجمعة، 09:00-12:00 و16:00-19:30، و12 ساعة + ساعتين */
const SETTINGS = deadlineSettingsFrom({
  hours: {
    closed_weekdays: [5],
    periods: [
      { from: "09:00", to: "12:00" },
      { from: "16:00", to: "19:30" },
    ],
  },
  holidays: [],
  seasons: [],
  reply_window_hours: 12,
  outside_hours_offset_hours: 2,
});

describe("موعد الرد الفعلي (القرار 10)", () => {
  it("طلب الخميس 19:31 يعرض «نرد قبل السبت 11:00»", () => {
    expect(replyDueText({ submitted_at: "2026-12-17T19:31" }, SETTINGS)).toBe("نرد قبل السبت 11:00");
    // نفس اللحظة بصيغة القاعدة (UTC)
    expect(replyDueText({ submitted_at: "2026-12-17T16:31:00+00:00" }, SETTINGS)).toBe("نرد قبل السبت 11:00");
  });

  it("الموعد داخل الدوام يبقى كما هو، وبعد الإغلاق أو بين الفترتين ينتقل لأول دوام + ساعتين", () => {
    // الأربعاء 07:00 + 12 = 19:00 داخل المسائية
    expect(replyDueLabel({ submitted_at: "2026-12-16T07:00" }, SETTINGS)).toBe("الأربعاء 19:00");
    // الأربعاء 09:10 + 12 = 21:10 بعد الإغلاق ← الخميس 09:00 + ساعتين
    expect(replyDueLabel({ submitted_at: "2026-12-16T09:10" }, SETTINGS)).toBe("الخميس 11:00");
    // 00:30 + 12 = 12:30 بين الفترتين ← 16:00 + ساعتين
    expect(replyDueLabel({ submitted_at: "2026-12-16T00:30" }, SETTINGS)).toBe("الأربعاء 18:00");
  });

  it("العطلة تُتخطى، ومدة الإيقاف تؤخر الموعد", () => {
    const withHoliday = deadlineSettingsFrom({ ...SETTINGS, holidays: [{ date: "2026-12-19", name: "عطلة اختبار" }] });
    expect(replyDueText({ submitted_at: "2026-12-17T19:31" }, withHoliday)).toBe("نرد قبل الأحد 11:00");
    // ساعة إيقاف: الأربعاء 07:00 تصير 08:00 ← 20:00 بعد الإغلاق ← الخميس 11:00
    expect(replyDueLabel({ submitted_at: "2026-12-16T07:00", paused_ms: 3_600_000 }, SETTINGS)).toBe("الخميس 11:00");
  });

  it("الطلب الذي ينتظر بيانات العميل بلا موعد، والموعد الذي مضى يُكتب كما كان", () => {
    expect(replyDueText({ submitted_at: "2026-12-16T07:00", awaiting_since: "2026-12-16T08:00" }, SETTINGS)).toContain("العدّاد متوقف");
    expect(replyDueText({ submitted_at: "2026-12-16T07:00" }, SETTINGS, "2026-12-16T19:30:01")).toBe("موعد الرد كان الأربعاء 19:00");
    expect(replyDueText({ submitted_at: "2026-12-16T07:00" }, SETTINGS, "2026-12-16T18:00")).toBe("نرد قبل الأربعاء 19:00");
  });

  it("الموعد البعيد (6 أيام فأكثر) يُكتب بتاريخه", () => {
    const long = deadlineSettingsFrom({ ...SETTINGS, holidays: [{ date: "2026-12-19", to: "2026-12-26" }] });
    expect(replyDueLabel({ submitted_at: "2026-12-17T19:31" }, long)).toBe("الأحد 27 ديسمبر 11:00");
  });
});

describe("القاعدة نصاً وإعدادات المتصفح", () => {
  it("النص العام يذكر المدة والإزاحة من الإعدادات", () => {
    expect(replyRuleText(SETTINGS)).toBe("نرد خلال 12 ساعة من إرسال طلبك، وإذا خلصت المهلة خارج الدوام نرد في أول ساعتين من الدوام اللي بعدها");
    expect(replyRuleText({ reply_window_hours: 6, outside_hours_offset_hours: 1 })).toBe(
      "نرد خلال 6 ساعات من إرسال طلبك، وإذا خلصت المهلة خارج الدوام نرد في أول ساعة من الدوام اللي بعدها",
    );
    expect(replyRuleText({})).toBe(replyRuleText(DEFAULT_DEADLINE_SETTINGS));
  });

  it("صيغ الساعات بعد «خلال»", () => {
    expect([1, 2, 3, 10, 11, 12, 24].map(hoursPhrase)).toEqual(["ساعة", "ساعتين", "3 ساعات", "10 ساعات", "11 ساعة", "12 ساعة", "24 ساعة"]);
  });

  it("deadlineSettingsFrom يترك الفترات بحدّيها فقط ويقبل شكل جدول site", () => {
    const fromSite = deadlineSettingsFrom({
      hours: { closed_weekdays: [5], opening_periods: [{ from: "09:00", to: "12:00" }] },
      holidays: ["2026-12-20"],
      seasons: [{ from: "2027-02-01", to: "2027-03-01", hours: { closed_weekdays: [5], periods: [{ from: "20:00", to: "23:00" }] } }],
    });
    expect(fromSite).toEqual({
      hours: { closed_weekdays: [5], periods: [{ from: "09:00", to: "12:00" }] },
      holidays: [{ date: "2026-12-20" }],
      seasons: [{ from: "2027-02-01", to: "2027-03-01", hours: { closed_weekdays: [5], periods: [{ from: "20:00", to: "23:00" }] } }],
      reply_window_hours: 12,
      payment_window_hours: null,
      outside_hours_offset_hours: 2,
    });
    const extra = deadlineSettingsFrom({
      hours: { closed_weekdays: [5], periods: [{ key: "am", name: "الصباحية", from: "09:00", to: "12:00", slots: ["09:00"] }] as never },
    });
    expect(extra.hours).toEqual({ closed_weekdays: [5], periods: [{ from: "09:00", to: "12:00" }] });
    expect(JSON.parse(JSON.stringify(extra))).toEqual(extra);
  });
});
