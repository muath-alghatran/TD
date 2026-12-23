import { describe, expect, it } from "vitest";
import {
  agentReplyDueAt,
  DEFAULT_DEADLINE_SETTINGS,
  DEFAULT_QUIET_HOURS,
  isQuietTime,
  isArrivalOverdue,
  isShipmentStale,
  paymentClock,
  paymentDueAt,
  paymentStatusAt,
  promiseRisk,
  quickDamageWindow,
  quietTimeEnd,
  replyClock,
  replyDueAt,
  resumeTimer,
  returnWindow,
  type DeadlineSettings,
} from "./deadlines";
import { DEFAULT_CALENDAR, formatRiyadhClock, formatRiyadhDayTime, HOUR_MS, riyadhDate, type WorkingCalendar } from "./working-hours";

const at = (local: string) => new Date(`${local}:00+03:00`);
const local = (d: Date) => `${riyadhDate(d)} ${formatRiyadhClock(d)}`;
const S = DEFAULT_DEADLINE_SETTINGS;

describe("عدّاد الرد (12 ساعة بالدوام) مع الإيقاف", () => {
  it("طلب الخميس 19:31 يعرض «نرد قبل السبت 11:00»", () => {
    const due = replyDueAt({ submitted_at: at("2026-12-17T19:31") }, S);
    expect(formatRiyadhDayTime(due)).toBe("السبت 11:00");
  });

  it("الباقي والتلون في آخر ساعتين", () => {
    const timer = { submitted_at: at("2026-12-20T05:00") }; // الموعد الأحد 17:00
    expect(replyClock(timer, at("2026-12-20T10:00"), S)).toEqual({
      due: at("2026-12-20T17:00"),
      remaining_ms: 7 * HOUR_MS,
      paused: false,
      overdue: false,
      urgent: false,
    });
    expect(replyClock(timer, at("2026-12-20T15:00"), S).urgent).toBe(true);
    const late = replyClock(timer, at("2026-12-20T17:00"), S);
    expect(late.overdue).toBe(true);
    expect(late.urgent).toBe(false);
    expect(late.remaining_ms).toBe(0);
  });

  it("«بانتظار بيانات منك» يوقف العدّاد: الباقي ثابت عند لحظة الإيقاف ولا موعد", () => {
    const timer = { submitted_at: at("2026-12-20T05:00"), paused_ms: 0, awaiting_since: at("2026-12-20T09:00") };
    const early = replyClock(timer, at("2026-12-20T10:00"), S);
    const later = replyClock(timer, at("2026-12-21T10:00"), S);
    expect(early).toEqual({ due: null, remaining_ms: 8 * HOUR_MS, paused: true, overdue: false, urgent: false });
    expect(later.remaining_ms).toBe(8 * HOUR_MS);
  });

  it("الاستئناف يضيف مدة الإيقاف ويزيح الموعد بقاعدة الدوام", () => {
    const paused = { submitted_at: at("2026-12-20T05:00"), paused_ms: 0, awaiting_since: at("2026-12-20T09:00") };
    const resumed = resumeTimer(paused, at("2026-12-20T10:30"));
    expect(resumed).toEqual({ paused_ms: 1.5 * HOUR_MS, awaiting_since: null });
    // 05:00 + 1.5 ساعة + 12 = 18:30 داخل الدوام
    expect(local(replyDueAt({ submitted_at: paused.submitted_at, ...resumed }, S))).toBe("2026-12-20 18:30");
    // إيقاف ثانٍ يتراكم
    expect(resumeTimer({ ...paused, paused_ms: HOUR_MS }, at("2026-12-20T10:00"))).toEqual({ paused_ms: 2 * HOUR_MS, awaiting_since: null });
    expect(resumeTimer({ submitted_at: paused.submitted_at, paused_ms: 5 }, at("2026-12-20T10:00"))).toEqual({ paused_ms: 5, awaiting_since: null });
  });

  it("مهلة الرد من الإعدادات", () => {
    const six: DeadlineSettings = { ...S, reply_window_hours: 6 };
    // 09:00 + 6 = 15:00 بين الفترتين ← 16:00 + ساعتين
    expect(local(replyDueAt({ submitted_at: at("2026-12-20T09:00") }, six))).toBe("2026-12-20 18:00");
  });
});

describe("رابط الدفع: يبدأ بـ«أرسلتها» لا بفتح wa.me", () => {
  it("رابط أُرسل الخميس 19:00 ينتهي السبت 11:00", () => {
    expect(local(paymentDueAt(at("2026-12-17T19:00"), S))).toBe("2026-12-19 11:00");
  });

  it("قبل «أرسلتها» لا عدّاد", () => {
    expect(paymentClock(null, at("2026-12-17T20:00"), S)).toBeNull();
  });

  it("منتهي بعد الموعد", () => {
    const sent = at("2026-12-17T19:00");
    expect(paymentClock(sent, at("2026-12-19T10:59"), S)?.expired).toBe(false);
    expect(paymentClock(sent, at("2026-12-19T11:00"), S)?.expired).toBe(true);
  });

  it("«انتهت مهلة الدفع» حالة دفع تُحسب وقت القراءة", () => {
    const sent = at("2026-12-17T19:00");
    expect(paymentStatusAt({ payment_status: "unpaid", payment_link_sent_at: sent }, at("2026-12-19T10:00"), S)).toBe("unpaid");
    expect(paymentStatusAt({ payment_status: "unpaid", payment_link_sent_at: sent }, at("2026-12-19T11:00"), S)).toBe("expired");
    expect(paymentStatusAt({ payment_status: "unpaid", payment_link_sent_at: null }, at("2026-12-30T11:00"), S)).toBe("unpaid");
    expect(paymentStatusAt({ payment_status: "paid", payment_link_sent_at: sent }, at("2026-12-30T11:00"), S)).toBe("paid");
  });
});

describe("«الوعد مهدد» بأيام العمل", () => {
  it("قبل استلام الناقل: مهدد إذا قلّت الأيام الباقية عن أيام شحن المدينة", () => {
    // الأحد 20 والوعد الأربعاء 23: باقي 3 أيام عمل
    expect(promiseRisk({ now: at("2026-12-20T10:00"), due_date: "2026-12-23", city_ship_days: 3 }, DEFAULT_CALENDAR)).toEqual({
      risk: "ok",
      remaining_days: 3,
    });
    expect(promiseRisk({ now: at("2026-12-20T10:00"), due_date: "2026-12-23", city_ship_days: 4 }, DEFAULT_CALENDAR).risk).toBe("at_risk");
  });

  it("الجمعة لا تُحسب من الأيام الباقية", () => {
    // الخميس 17 والوعد السبت 19: باقي يوم عمل واحد
    expect(promiseRisk({ now: at("2026-12-17T10:00"), due_date: "2026-12-19", city_ship_days: 2 }, DEFAULT_CALENDAR)).toEqual({
      risk: "at_risk",
      remaining_days: 1,
    });
  });

  it("بعد استلام الناقل: مهدد قبل الكسر بيوم", () => {
    const picked = at("2026-12-20T16:00");
    expect(promiseRisk({ now: at("2026-12-21T10:00"), due_date: "2026-12-23", picked_up_at: picked, city_ship_days: 3 }, DEFAULT_CALENDAR).risk).toBe("ok");
    expect(promiseRisk({ now: at("2026-12-22T10:00"), due_date: "2026-12-23", picked_up_at: picked, city_ship_days: 3 }, DEFAULT_CALENDAR).risk).toBe(
      "at_risk",
    );
    expect(promiseRisk({ now: at("2026-12-23T10:00"), due_date: "2026-12-23", picked_up_at: picked }, DEFAULT_CALENDAR).risk).toBe("at_risk");
  });

  it("بلا أيام شحن معروفة يُطبَّق تعريف ما بعد الاستلام", () => {
    expect(promiseRisk({ now: at("2026-12-20T10:00"), due_date: "2026-12-23" }, DEFAULT_CALENDAR).risk).toBe("ok");
    expect(promiseRisk({ now: at("2026-12-22T10:00"), due_date: "2026-12-23" }, DEFAULT_CALENDAR).risk).toBe("at_risk");
  });

  it("مكسور بعد مضي يوم الوعد", () => {
    expect(promiseRisk({ now: at("2026-12-24T00:10"), due_date: "2026-12-23" }, DEFAULT_CALENDAR)).toEqual({ risk: "broken", remaining_days: 0 });
  });
});

describe("ساعات بلا تذكيرات (22:00 إلى 8:00)", () => {
  it("تعبر منتصف الليل", () => {
    expect(isQuietTime(at("2026-12-17T21:59"), DEFAULT_QUIET_HOURS)).toBe(false);
    expect(isQuietTime(at("2026-12-17T22:00"), DEFAULT_QUIET_HOURS)).toBe(true);
    expect(isQuietTime(at("2026-12-18T03:00"), DEFAULT_QUIET_HOURS)).toBe(true);
    expect(isQuietTime(at("2026-12-18T08:00"), DEFAULT_QUIET_HOURS)).toBe(false);
    expect(isQuietTime(at("2026-12-18T03:00"), null)).toBe(false);
  });

  it("فترة داخل اليوم", () => {
    expect(isQuietTime(at("2026-12-17T13:00"), { from: "12:00", to: "16:00" })).toBe(true);
    expect(isQuietTime(at("2026-12-17T16:00"), { from: "12:00", to: "16:00" })).toBe(false);
  });

  it("أول لحظة يُسمح فيها بالتذكير", () => {
    expect(quietTimeEnd(at("2026-12-17T23:00"), DEFAULT_QUIET_HOURS)).toEqual(at("2026-12-18T08:00"));
    expect(quietTimeEnd(at("2026-12-18T02:00"), DEFAULT_QUIET_HOURS)).toEqual(at("2026-12-18T08:00"));
    expect(quietTimeEnd(at("2026-12-18T09:15"), DEFAULT_QUIET_HOURS)).toEqual(at("2026-12-18T09:15"));
  });
});

describe("طوابير الشحن والإرجاع", () => {
  it("الشحنة بلا حركة 3 أيام عمل", () => {
    const last = at("2026-12-17T15:00"); // الخميس
    expect(isShipmentStale(last, at("2026-12-20T10:00"), 3, DEFAULT_CALENDAR)).toBe(false); // السبت والأحد
    expect(isShipmentStale(last, at("2026-12-21T10:00"), 3, DEFAULT_CALENDAR)).toBe(true);
    expect(isShipmentStale(last, at("2026-12-30T10:00"), null, DEFAULT_CALENDAR)).toBe(false);
  });

  it("فات يوم الوصول المتوقع من أول اليوم التالي، لا من ساعة الحفظ 12:00", () => {
    // المشرف يدخل اليوم وحده، والنموذج يحفظه 12:00 بتوقيت الرياض (تعيده القاعدة 09:00 UTC)
    for (const expected of ["2026-12-25T12:00:00+03:00", "2026-12-25T09:00:00+00:00"]) {
      expect(isArrivalOverdue(expected, at("2026-12-24T18:00"))).toBe(false);
      expect(isArrivalOverdue(expected, at("2026-12-25T11:59"))).toBe(false);
      expect(isArrivalOverdue(expected, at("2026-12-25T12:01"))).toBe(false);
      expect(isArrivalOverdue(expected, at("2026-12-25T23:59"))).toBe(false);
      expect(isArrivalOverdue(expected, at("2026-12-26T00:00"))).toBe(true);
      expect(isArrivalOverdue(expected, at("2026-12-27T09:00"))).toBe(true);
    }
    expect(isArrivalOverdue(null, at("2026-12-26T00:00"))).toBe(false);
    expect(isArrivalOverdue(undefined, at("2026-12-26T00:00"))).toBe(false);
  });

  it("طلب الإرجاع متاح خلال 7 أيام من التسليم حتى نهاية اليوم السابع", () => {
    const delivered = at("2026-12-01T10:00");
    expect(returnWindow(delivered, at("2026-12-08T23:59"), 7)).toEqual({ open: true, closes_at: at("2026-12-09T00:00") });
    expect(returnWindow(delivered, at("2026-12-09T00:00"), 7).open).toBe(false);
    expect(returnWindow(delivered, at("2026-12-01T09:00"), 7).open).toBe(false);
  });

  it("البلاغ السريع عن التلف خلال 48 ساعة", () => {
    const delivered = at("2026-12-17T10:00");
    expect(quickDamageWindow(delivered, at("2026-12-19T09:59"))).toEqual({ quick: true, ends_at: at("2026-12-19T10:00") });
    expect(quickDamageWindow(delivered, at("2026-12-19T10:00")).quick).toBe(false);
  });
});

describe("مهلة رد المندوب بساعات دوامه", () => {
  it("بلا دوام للمندوب يُستعمل دوام المركز", () => {
    expect(local(agentReplyDueAt(at("2026-12-17T19:00"), { ...DEFAULT_CALENDAR, agent_reply_hours: 2 }))).toBe("2026-12-19 10:30");
  });

  it("بدوامه المستقل", () => {
    const cal: WorkingCalendar & { agent_hours: { closed_weekdays: number[]; periods: { from: string; to: string }[] } } = {
      ...DEFAULT_CALENDAR,
      agent_hours: { closed_weekdays: [5], periods: [{ from: "10:00", to: "22:00" }] },
    };
    expect(local(agentReplyDueAt(at("2026-12-17T21:00"), cal))).toBe("2026-12-19 11:00");
  });
});
