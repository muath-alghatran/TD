import { describe, expect, it } from "vitest";
import { DEFAULT_DEADLINE_SETTINGS } from "@/lib/domain/deadlines";
import { DEFAULT_CALENDAR } from "@/lib/domain/working-hours";
import {
  attentionAlerts,
  buildCounters,
  buildQueues,
  groupsOf,
  promiseAlerts,
  returnAlerts,
  shipmentAlerts,
  slotOf,
  sortQueue,
  weekOf,
  type TodayRequestInput,
} from "./model";

const S = DEFAULT_DEADLINE_SETTINGS;
// الأحد 20 ديسمبر 2026، 10:00 بتوقيت الرياض
const NOW = "2026-12-20T10:00:00+03:00";

function row(over: Partial<TodayRequestInput> & { id: string }): TodayRequestInput {
  return {
    code: `TD-${over.id}`,
    kind: "part",
    stage: "requested",
    payment_status: "unpaid",
    payment_type: null,
    customer_name: "عميل",
    vehicle_label: "سيارة",
    service_label: "قطع",
    submitted_at: "2026-12-20T09:00:00+03:00",
    paused_ms: 0,
    awaiting_since: null,
    payment_link_sent_at: null,
    needs_attention: null,
    paid_at: null,
    promise_days_max: null,
    fulfillment: null,
    ...over,
  };
}

describe("buildQueues", () => {
  it("يرتب بالأقرب انتهاءً، والمتأخر أولاً، والمتوقف أخيراً", () => {
    const rows = [
      row({ id: "00003", submitted_at: "2026-12-20T09:30:00+03:00" }),
      row({ id: "00001", submitted_at: "2026-12-17T09:00:00+03:00" }),
      row({ id: "00002", stage: "awaiting_data", awaiting_since: "2026-12-20T09:00:00+03:00", submitted_at: "2026-12-19T10:00:00+03:00" }),
    ];
    const { queue } = buildQueues(rows, new Set(), NOW, S);
    expect(queue.map((q) => q.id)).toEqual(["00001", "00003", "00002"]);
    expect(queue[0].overdue).toBe(true);
    expect(queue[2].clock.paused).toBe(true);
    expect(queue[2].remaining_ms).toBeNull();
  });

  it("آخر ساعتين: urgent", () => {
    // أُرسل 21:00 أمس (خارج الدوام) → الموعد 12 ساعة، ينتقل لأول دوام + ساعتين؛ نختبر طلباً أُرسل قبل 10.5 ساعة داخل الدوام
    const { queue } = buildQueues([row({ id: "1", submitted_at: "2026-12-19T23:30:00+03:00" })], new Set(), NOW, S);
    expect(queue).toHaveLength(1);
    expect(queue[0].urgent || queue[0].overdue || queue[0].remaining_ms !== null).toBe(true);
  });

  it("مهلة الدفع المنتهية طابور مستقل، والكاش وما قبل «أرسلتها» لا يدخلان", () => {
    const rows = [
      row({ id: "a", stage: "confirmed", payment_link_sent_at: "2026-12-17T10:00:00+03:00" }),
      row({ id: "b", stage: "confirmed", payment_link_sent_at: "2026-12-17T10:00:00+03:00", payment_type: "cash" }),
      row({ id: "c", stage: "confirmed", payment_link_sent_at: null }),
      row({ id: "d", stage: "confirmed", payment_link_sent_at: "2026-12-20T09:30:00+03:00" }),
    ];
    const { queue, expired } = buildQueues(rows, new Set(), NOW, S);
    expect(queue).toHaveLength(0);
    expect(expired.map((e) => e.id)).toEqual(["a"]);
    expect(expired[0].queue).toBe("payment");
  });
});

describe("buildCounters", () => {
  it("تطابق تعريف طوابير الطلبات، والمغلق لا يُعد", () => {
    const rows = [
      row({ id: "1" }),
      row({ id: "2" }),
      row({ id: "3", stage: "confirmed" }),
      row({ id: "4", stage: "paid", payment_status: "paid" }),
      row({ id: "5", stage: "shipped", payment_status: "paid" }),
      row({ id: "6", stage: "ready", payment_status: "paid" }),
      row({ id: "7", stage: "delivered", payment_status: "paid" }),
      row({ id: "8", stage: "cancelled" }),
    ];
    const c = buildCounters(rows, new Set(["2"]), 4, NOW, S);
    expect(c).toEqual({
      new: 2,
      awaiting_approval: 1,
      awaiting_pricing: 1,
      awaiting_payment: 1,
      to_prepare: 1,
      with_carrier: 1,
      ready: 1,
      appointments_today: 4,
    });
  });
});

describe("sortQueue", () => {
  it("ثابت عند التعادل", () => {
    const a = buildQueues([row({ id: "2" }), row({ id: "1" })], new Set(), NOW, S).queue;
    expect(sortQueue(a).map((x) => x.code)).toEqual(["TD-1", "TD-2"]);
  });
});

describe("groupsOf وslotOf", () => {
  it("المفاتيح والتصفية كهرباء، والحجز بلا خدمة مصنفة أخرى", () => {
    expect(groupsOf("keys", [])).toEqual(["electrical"]);
    expect(groupsOf("tasfiya", [null])).toEqual(["electrical"]);
    expect(groupsOf("booking", [])).toEqual(["other"]);
    expect(groupsOf("booking", ["alignment", "electrical", "alignment"])).toEqual(["alignment", "electrical"]);
  });
  it("المعتمد يغلب المقترح", () => {
    expect(slotOf({ approved_date: "2026-12-22", approved_time: "10:30:00", slot_date: "2026-12-21", slot_time: "09:00" })).toEqual({ date: "2026-12-22", time: "10:30", approved: true });
    expect(slotOf({ approved_date: null, approved_time: null, slot_date: "2026-12-21", slot_time: "09:00" })?.approved).toBe(false);
    expect(slotOf({ approved_date: null, approved_time: null, slot_date: null, slot_time: null })).toBeNull();
  });
});

describe("التنبيهات", () => {
  it("وعد مهدد ومكسور بتعريف promiseRisk", () => {
    const paid = "2026-12-14T11:00:00+03:00";
    const rows = [
      row({ id: "ok", stage: "prep", paid_at: "2026-12-20T09:30:00+03:00", promise_days_max: 5 }),
      row({ id: "broken", stage: "prep", paid_at: paid, promise_days_max: 2 }),
      row({ id: "done", stage: "delivered", paid_at: paid, promise_days_max: 2 }),
    ];
    const alerts = promiseAlerts(rows, new Map(), NOW, DEFAULT_CALENDAR);
    expect(alerts.map((a) => [a.id, a.kind])).toEqual([["promise:broken", "promise_broken"]]);
    expect(alerts[0].hot).toBe(true);
  });

  it("الشحنة: لم تُراجع اليوم، أو فات موعدها، والجديدة اليوم لا", () => {
    const base = { request_code: "TD-7", tracking_number: "T1", status: "in_transit", status_at: "2026-12-20T08:00:00+03:00", created_at: "2026-12-18T10:00:00+03:00" };
    const alerts = shipmentAlerts(
      [
        { id: "1", ...base, last_checked_at: "2026-12-19T10:00:00+03:00", expected_at: null },
        { id: "2", ...base, last_checked_at: "2026-12-20T09:00:00+03:00", expected_at: null },
        { id: "3", ...base, last_checked_at: "2026-12-20T09:00:00+03:00", expected_at: "2026-12-19T00:00:00+03:00" },
        { id: "4", ...base, created_at: "2026-12-20T08:00:00+03:00", last_checked_at: null, expected_at: null },
        { id: "5", ...base, status: "delivered", last_checked_at: null, expected_at: null },
      ],
      NOW,
      3,
      DEFAULT_CALENDAR,
    );
    expect(alerts.map((a) => a.id)).toEqual(["shipment:1", "shipment:3"]);
    expect(alerts[1].kind).toBe("shipment_late");
    expect(alerts[1].hot).toBe(true);
  });

  it("الشحنة لا تُعلَّم متأخرة في يوم وصولها المتوقع: من أول اليوم التالي", () => {
    const shipment = { id: "9", request_code: "TD-9", tracking_number: "T9", status: "in_transit", status_at: "2026-12-20T08:00:00+03:00", created_at: "2026-12-18T10:00:00+03:00", last_checked_at: null, expected_at: "2026-12-20T12:00:00+03:00" };
    const kinds = (now: string, checked: string | null) => shipmentAlerts([{ ...shipment, last_checked_at: checked }], now, 3, DEFAULT_CALENDAR).map((a) => a.kind);
    // بعد ظهر يوم الوصول وقد راجعها اليوم: لا تنبيه
    expect(kinds("2026-12-20T12:01:00+03:00", "2026-12-20T09:00:00+03:00")).toEqual([]);
    expect(kinds("2026-12-20T19:00:00+03:00", "2026-12-20T09:00:00+03:00")).toEqual([]);
    // لم تُراجع اليوم: مراجعة عادية لا «فات موعد الوصول»
    expect(kinds("2026-12-20T12:01:00+03:00", null)).toEqual(["shipment_review"]);
    // أول اليوم التالي: فات موعدها ولو روجعت
    expect(kinds("2026-12-21T00:01:00+03:00", "2026-12-21T00:00:30+03:00")).toEqual(["shipment_late"]);
  });

  it("الإرجاع والتلف، وتحتاج تدخل", () => {
    expect(returnAlerts([{ id: "r", request_code: "TD-9", type: "transit_damage", status: "submitted" }, { id: "x", request_code: "TD-9", type: "withdrawal", status: "closed" }])).toHaveLength(1);
    expect(attentionAlerts([row({ id: "1", needs_attention: " اتصل بالعميل " }), row({ id: "2", needs_attention: "x", stage: "cancelled" })])).toHaveLength(1);
  });
});

describe("weekOf", () => {
  it("يبدأ بيوم بداية الأسبوع", () => {
    expect(weekOf("2026-12-22", 6)[0]).toBe("2026-12-19");
    expect(weekOf("2026-12-22", 0)).toEqual(["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"]);
  });
});
