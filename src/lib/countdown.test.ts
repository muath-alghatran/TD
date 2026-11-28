import { describe, expect, it } from "vitest";
import { countdownState, formatClock } from "./countdown";

const CREATED = "2026-11-28T09:00:00.000Z";
const at = (iso: string) => Math.floor(Date.parse(iso) / 1000);

describe("formatClock", () => {
  it("يكتب الساعات والدقائق والثواني بخانتين", () => {
    expect(formatClock(0)).toBe("00:00:00");
    expect(formatClock(59)).toBe("00:00:59");
    expect(formatClock(9 * 3600 + 42 * 60 + 18)).toBe("09:42:18");
    expect(formatClock(12 * 3600)).toBe("12:00:00");
  });

  it("لا ينزل تحت الصفر", () => {
    expect(formatClock(-5)).toBe("00:00:00");
  });
});

describe("countdownState", () => {
  it("يبدأ من مدة الرد كاملة عند إرسال الطلب", () => {
    expect(countdownState(CREATED, at(CREATED), 12)).toEqual({ clock: "12:00:00", elapsedPercent: 0, done: false });
  });

  it("يعدّ تنازلياً، وشريط التقدم يساوي المنقضي من المدة", () => {
    const state = countdownState(CREATED, at("2026-11-28T11:17:42.000Z"), 12);
    expect(state.clock).toBe("09:42:18");
    expect(state.elapsedPercent).toBe(19);
    expect(state.done).toBe(false);
  });

  it("يثبت على الصفر بعد انتهاء المدة", () => {
    expect(countdownState(CREATED, at("2026-11-28T21:00:00.000Z"), 12)).toEqual({ clock: "00:00:00", elapsedPercent: 100, done: true });
    expect(countdownState(CREATED, at("2026-11-30T08:00:00.000Z"), 12).clock).toBe("00:00:00");
  });

  it("وقت إرسال في المستقبل أو غير صالح لا يزيد العدّاد عن المدة", () => {
    expect(countdownState("2026-11-28T10:00:00.000Z", at(CREATED), 12).clock).toBe("12:00:00");
    expect(countdownState("ليس تاريخاً", at(CREATED), 12).clock).toBe("12:00:00");
  });
});
