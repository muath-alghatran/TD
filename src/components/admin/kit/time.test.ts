import { describe, expect, it } from "vitest";
import { countdownState, durationLong, durationShort, formatClock, formatDay, formatDayTime, formatDue, timeAgo } from "./time";

const MIN = 60_000;
const HOUR = 60 * MIN;
// الخميس 17 ديسمبر 2026، 19:31 بتوقيت الرياض
const THU_1931 = Date.parse("2026-12-17T16:31:00Z");

describe("أوقات الرياض بأرقام لاتينية", () => {
  it("الساعة 24 ساعة بتوقيت الرياض مهما كانت منطقة الجهاز", () => {
    expect(formatClock(THU_1931)).toBe("19:31");
    expect(formatClock("2026-12-17T21:05:00Z")).toBe("00:05");
  });

  it("اليوم والوقت والموعد", () => {
    expect(formatDay(THU_1931)).toBe("الخميس 17 ديسمبر");
    expect(formatDayTime(THU_1931)).toBe("الخميس 17 ديسمبر، 19:31");
    expect(formatDue("2026-12-19T08:00:00Z")).toBe("قبل السبت 11:00");
    expect(formatDayTime(THU_1931)).not.toMatch(/[٠-٩]/);
  });
});

describe("المدد", () => {
  it("مختصرة للشارة", () => {
    expect(durationShort(3 * HOUR + 20 * MIN + 59_000)).toBe("3س 20د");
    expect(durationShort(45 * MIN)).toBe("45د");
    expect(durationShort(2 * HOUR)).toBe("2س");
    expect(durationShort(26 * HOUR)).toBe("يوم و2س");
    expect(durationShort(72 * HOUR)).toBe("3 أيام");
    expect(durationShort(30_000)).toBe("أقل من دقيقة");
    expect(durationShort(-90 * MIN)).toBe("1س 30د");
  });

  it("بالكلمات وصيغ العدد", () => {
    expect(durationLong(3 * HOUR + 20 * MIN)).toBe("3 ساعات و20 دقيقة");
    expect(durationLong(2 * HOUR + 2 * MIN)).toBe("ساعتان ودقيقتان");
    expect(durationLong(HOUR + MIN)).toBe("ساعة ودقيقة");
    expect(durationLong(11 * HOUR)).toBe("11 ساعة");
    expect(durationLong(49 * HOUR + 5 * MIN)).toBe("يومان وساعة");
  });

  it("منذ متى", () => {
    expect(timeAgo(THU_1931, THU_1931 + 20_000)).toBe("الآن");
    expect(timeAgo(THU_1931, THU_1931 + 5 * MIN)).toBe("قبل 5 دقائق");
  });
});

describe("عدّاد الوعد: يتلون في آخر ساعتين", () => {
  const due = THU_1931 + 5 * HOUR;

  it("قبل الترطيب: الموعد نفسه فيتطابق الخادم والمتصفح", () => {
    expect(countdownState({ due, nowMs: 0 })).toEqual({ tone: "idle", text: "قبل الجمعة 00:31", label: "الموعد قبل الجمعة 00:31" });
  });

  it("عادي، ثم آخر ساعتين، ثم متأخر", () => {
    expect(countdownState({ due, nowMs: THU_1931 })).toMatchObject({ tone: "normal", text: "باقي 5س" });
    expect(countdownState({ due, nowMs: due - 2 * HOUR - MIN }).tone).toBe("normal");
    expect(countdownState({ due, nowMs: due - 2 * HOUR })).toMatchObject({ tone: "urgent", text: "باقي 2س" });
    expect(countdownState({ due, nowMs: due - 10 * MIN })).toMatchObject({ tone: "urgent", text: "باقي 10د" });
    expect(countdownState({ due, nowMs: due })).toMatchObject({ tone: "overdue", text: "متأخر أقل من دقيقة" });
    const late = countdownState({ due, nowMs: due + 25 * MIN });
    expect(late.tone).toBe("overdue");
    expect(late.text).toBe("متأخر 25د");
    expect(late.label).toContain("متأخر 25 دقيقة عن الموعد");
  });

  it("متوقف بانتظار العميل، والباقي لحظة الإيقاف في الوصف", () => {
    expect(countdownState({ due: null, nowMs: THU_1931, paused: true, frozenMs: 3 * HOUR })).toEqual({
      tone: "paused",
      text: "متوقف",
      label: "العدّاد متوقف بانتظار العميل، والباقي 3 ساعات",
    });
    expect(countdownState({ due: null, nowMs: THU_1931 })).toMatchObject({ tone: "idle", text: "بلا موعد" });
  });
});
