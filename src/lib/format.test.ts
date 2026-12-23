import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * اللحظة المحفوظة تُعرض بتوقيت المركز أياً كان توقيت العملية (القرار 382): خادم Vercel يعمل بـUTC وجهاز
 * العميل بتوقيت الرياض، وكلاهما يكتب النص نفسه. كل اختبار يبدّل process.env.TZ ثم يحمّل format.ts من
 * جديد، كعملية بدأت في تلك المنطقة (منسّقات Intl تثبّت منطقتها عند إنشائها).
 */

const ZONES = ["UTC", "Asia/Riyadh", "America/New_York", "Asia/Tokyo"];
const ORIGINAL_TZ = process.env.TZ;

async function formatIn(zone: string): Promise<typeof import("./format")> {
  process.env.TZ = zone;
  vi.resetModules();
  return import("./format");
}

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
  vi.resetModules();
});

// الأربعاء 23 ديسمبر 2026، 11:02 صباحاً بتوقيت الرياض
const WED_1102 = new Date("2026-12-23T08:02:00Z");

it("تبديل process.env.TZ يغيّر توقيت العملية فعلاً", () => {
  const hourIn = (zone: string) => {
    process.env.TZ = zone;
    return WED_1102.getHours();
  };
  expect(hourIn("UTC")).toBe(8);
  expect(hourIn("Asia/Riyadh")).toBe(11);
  expect(hourIn("America/New_York")).toBe(3);
  expect(hourIn("Asia/Tokyo")).toBe(17);
});

describe("اللحظة المحفوظة بتوقيت المركز", () => {
  for (const zone of ZONES) {
    it(`الساعة والتاريخ واحدة والعملية بتوقيت ${zone}`, async () => {
      const { formatClock, formatFullDate, formatShortDate } = await formatIn(zone);
      expect(formatClock(WED_1102)).toEqual({ time: "11:02", period: "ص" });
      expect(formatShortDate(WED_1102)).toBe("23 ديسمبر");
      expect(formatFullDate(WED_1102)).toBe("23 ديسمبر 2026");
      // بعد منتصف الليل في الرياض واليوم ما زال السابق في UTC: التاريخ تاريخ الرياض
      const afterMidnight = new Date("2026-12-23T21:30:00Z");
      expect(formatClock(afterMidnight)).toEqual({ time: "12:30", period: "ص" });
      expect(formatShortDate(afterMidnight)).toBe("24 ديسمبر");
      expect(formatFullDate(afterMidnight)).toBe("24 ديسمبر 2026");
      // آخر السنة: 31 ديسمبر 22:00 UTC هو 1 يناير في الرياض
      expect(formatFullDate(new Date("2026-12-31T22:00:00Z"))).toBe("1 يناير 2027");
    });
  }

  it("حدود نظام 12 ساعة، وبأرقام لاتينية", async () => {
    const { formatClock, formatFullDate, formatShortDate } = await formatIn("UTC");
    expect(formatClock(new Date("2026-12-23T09:00:00Z"))).toEqual({ time: "12:00", period: "م" });
    expect(formatClock(new Date("2026-12-23T21:00:00Z"))).toEqual({ time: "12:00", period: "ص" });
    expect(formatClock(new Date("2026-12-23T16:30:00Z"))).toEqual({ time: "07:30", period: "م" });
    expect(formatClock(new Date("2026-12-23T20:59:00Z"))).toEqual({ time: "11:59", period: "م" });
    expect(`${formatShortDate(WED_1102)} ${formatFullDate(WED_1102)}`).not.toMatch(/[٠-٩]/);
  });
});

describe("يوم التقويم بالتوقيت الذي بُني به", () => {
  for (const zone of ZONES) {
    it(`خانة التقويم المبنية محلياً تُعرض بيومها والعملية بتوقيت ${zone}`, async () => {
      const { formatDayDate, formatDayNumber, formatWeekday } = await formatIn(zone);
      // خانة 24 ديسمبر 2026 كما يبنيها التقويم: منتصف ليل الجهاز
      const day = new Date(2026, 11, 24);
      expect(formatDayDate(day)).toBe("الخميس، 24 ديسمبر");
      expect(formatWeekday(day)).toBe("الخميس");
      expect(formatDayNumber(day)).toBe("24");
    });
  }
});
