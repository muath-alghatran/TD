import { describe, expect, it } from "vitest";
import {
  applyShipmentEvent,
  canShipmentTransition,
  canTransition,
  conditionMet,
  CUSTOMER_STAGE_LABELS,
  mapCarrierStatus,
  nextStages,
  SHIPMENT_STATUSES,
  SHIPMENT_TRANSITIONS,
  STAFF_STAGE_LABELS,
  TRANSITION_TABLE,
  TRANSITIONS,
  transitionRules,
  type TransitionRequestFacts,
} from "./transitions";
import { REQUEST_STAGES } from "./types";

const UNPAID: TransitionRequestFacts = { payment_status: "unpaid", payment_type: null, fulfillment: "ship", items: [], has_customer_shipment: false };
const PRICED_ITEM = { item_type: "part", status: "active", unit_price: 45000, matched_at: null };

describe("جدول الانتقالات (الخطة القسم 6) حرفياً", () => {
  it("14 سطراً كما في الخطة، و30 صفاً في stage_transitions", () => {
    expect(TRANSITION_TABLE).toHaveLength(14);
    expect(TRANSITIONS).toHaveLength(30);
  });

  it("صفوف بأعمدة الجدول، وكل صف فريد", () => {
    const keys = TRANSITIONS.map((r) => `${r.kind}|${r.from_stage}|${r.to_stage}|${r.permission}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(TRANSITIONS[0]).toEqual({ kind: "part", from_stage: "requested", to_stage: "awaiting_data", permission: "approve", requires: [] });
  });

  it("الشحن: الأربعة شروط لطلب القطع فقط وبصلاحية ship", () => {
    expect(transitionRules("part", "prep", "shipped")).toEqual([
      { kind: "part", from_stage: "prep", to_stage: "shipped", permission: "ship", requires: ["paid", "matched", "shipment", "ship"] },
    ]);
    expect(transitionRules("booking", "prep", "shipped")).toEqual([]);
  });

  it("إلغاء العميل قبل الدفع بشرط unpaid، والمشرف بصلاحية cancel بلا شرط", () => {
    const rows = TRANSITIONS.filter((r) => r.to_stage === "cancelled" && r.from_stage === "confirmed");
    expect(rows).toEqual([
      { kind: null, from_stage: "confirmed", to_stage: "cancelled", permission: "customer", requires: ["unpaid"] },
      { kind: null, from_stage: "confirmed", to_stage: "cancelled", permission: "cancel", requires: [] },
    ]);
    expect(TRANSITIONS.some((r) => r.permission === "customer" && r.from_stage === "paid")).toBe(false);
  });

  it("التركيب للأنواع الأربعة بلا السطحة", () => {
    expect(TRANSITIONS.filter((r) => r.to_stage === "install").map((r) => r.kind)).toEqual(["booking", "keys", "tasfiya", "part"]);
  });

  it("لا انتقال يخرج من المرحلتين النهائيتين", () => {
    expect(TRANSITIONS.some((r) => r.from_stage === "delivered" || r.from_stage === "cancelled")).toBe(false);
  });

  it("أسماء كل المراحل للعميل والمشرف", () => {
    for (const stage of REQUEST_STAGES) {
      expect(CUSTOMER_STAGE_LABELS[stage]).toBeTruthy();
      expect(STAFF_STAGE_LABELS[stage]).toBeTruthy();
    }
    expect(CUSTOMER_STAGE_LABELS.awaiting_data).toBe("بانتظار بيانات منك");
    expect(CUSTOMER_STAGE_LABELS.shipped).toBe("مع شركة الشحن");
  });
});

describe("canTransition", () => {
  it("«شُحن» لطلب غير مدفوع يُرفض", () => {
    const r = canTransition({
      kind: "part",
      from: "prep",
      to: "shipped",
      perms: ["ship"],
      request: { ...UNPAID, items: [{ ...PRICED_ITEM, matched_at: "2026-12-16T10:00:00Z" }], has_customer_shipment: true },
    });
    expect(r).toMatchObject({ ok: false, reason: "condition", condition: "paid" });
    expect(r.message).toBe("الطلب غير مدفوع.");
  });

  it("«شُحن» بلا مطابقة يُرفض، وبلا شحنة يُرفض", () => {
    const paid = { ...UNPAID, payment_status: "paid" as const, items: [PRICED_ITEM], has_customer_shipment: true };
    expect(canTransition({ kind: "part", from: "prep", to: "shipped", perms: ["ship"], request: paid })).toMatchObject({ ok: false, condition: "matched" });
    const matched = { ...paid, items: [{ ...PRICED_ITEM, matched_at: "2026-12-16T10:00:00Z" }], has_customer_shipment: false };
    expect(canTransition({ kind: "part", from: "prep", to: "shipped", perms: ["ship"], request: matched })).toMatchObject({ ok: false, condition: "shipment" });
  });

  it("«شُحن» مدفوع ومطابق وبشحنة ينجح", () => {
    const r = canTransition({
      kind: "part",
      from: "prep",
      to: "shipped",
      perms: ["ship"],
      request: { payment_status: "paid", fulfillment: "ship", items: [{ ...PRICED_ITEM, matched_at: "2026-12-16T10:00:00Z" }], has_customer_shipment: true },
    });
    expect(r.ok).toBe(true);
    expect(r.rule?.permission).toBe("ship");
  });

  it("بلا الصلاحية يُرفض قبل الشروط", () => {
    expect(canTransition({ kind: "part", from: "prep", to: "shipped", perms: ["approve"], request: UNPAID })).toMatchObject({ ok: false, reason: "permission" });
  });

  it("الاعتماد يرفض بنداً بلا سعر، والبند المحذوف لا يُحسب", () => {
    const items = [PRICED_ITEM, { item_type: "part", status: "active", unit_price: null }];
    expect(canTransition({ kind: "part", from: "requested", to: "confirmed", perms: ["approve"], request: { ...UNPAID, items } })).toMatchObject({
      ok: false,
      condition: "priced",
    });
    const removed = [PRICED_ITEM, { item_type: "part", status: "removed", unit_price: null }];
    expect(canTransition({ kind: "part", from: "requested", to: "confirmed", perms: ["approve"], request: { ...UNPAID, items: removed } }).ok).toBe(true);
  });

  it("العميل يلغي قبل الدفع، ولا يلغي بعده", () => {
    expect(canTransition({ kind: "part", from: "confirmed", to: "cancelled", perms: ["customer"], request: UNPAID }).ok).toBe(true);
    expect(canTransition({ kind: "part", from: "confirmed", to: "cancelled", perms: ["customer"], request: { ...UNPAID, payment_status: "expired" } }).ok).toBe(true);
    expect(canTransition({ kind: "part", from: "paid", to: "cancelled", perms: ["customer"], request: { ...UNPAID, payment_status: "paid" } })).toMatchObject({
      ok: false,
      reason: "permission",
    });
    expect(canTransition({ kind: "booking", from: "confirmed", to: "cancelled", perms: ["customer"], request: { ...UNPAID, payment_status: "paid" } })).toMatchObject({
      ok: false,
      condition: "unpaid",
    });
  });

  it("العميل يستأنف «بانتظار بيانات منك»، ولا يعتمد", () => {
    expect(canTransition({ kind: "part", from: "awaiting_data", to: "requested", perms: ["customer"], request: { ...UNPAID, data_complete: true } }).ok).toBe(true);
    // بلا البيانات المطلوبة لا يرجع الطلب للمراجعة
    expect(canTransition({ kind: "part", from: "awaiting_data", to: "requested", perms: ["customer"], request: UNPAID })).toMatchObject({ ok: false, condition: "data_complete" });
    // المشرف يرجعه بلا هذا الشرط
    expect(canTransition({ kind: "part", from: "awaiting_data", to: "requested", perms: ["approve"], request: UNPAID }).ok).toBe(true);
    expect(canTransition({ kind: "part", from: "requested", to: "confirmed", perms: ["customer"], request: UNPAID }).reason).toBe("permission");
  });

  it("الكاش في المركز يسمح بالتجهيز قبل الدفع لغير التوصيل", () => {
    const cash = { ...UNPAID, payment_type: "cash" as const, fulfillment: "fit" as const };
    expect(canTransition({ kind: "part", from: "confirmed", to: "prep", perms: ["approve"], request: cash }).ok).toBe(true);
    expect(canTransition({ kind: "part", from: "confirmed", to: "prep", perms: ["approve"], request: { ...cash, fulfillment: "ship" } })).toMatchObject({
      ok: false,
      condition: "not_ship",
    });
  });

  it("التركيب للقطعة بطريقة fit فقط", () => {
    expect(canTransition({ kind: "part", from: "prep", to: "install", perms: ["approve"], request: { ...UNPAID, fulfillment: "fit" } }).ok).toBe(true);
    expect(canTransition({ kind: "part", from: "prep", to: "install", perms: ["approve"], request: { ...UNPAID, fulfillment: "pickup" } })).toMatchObject({
      ok: false,
      condition: "onsite",
    });
    expect(canTransition({ kind: "booking", from: "prep", to: "install", perms: ["approve"], request: { ...UNPAID, fulfillment: null } }).ok).toBe(true);
    expect(canTransition({ kind: "tow", from: "prep", to: "install", perms: ["approve"], request: UNPAID }).reason).toBe("no_rule");
  });

  it("المرحلة النهائية ونفس المرحلة وما لا قاعدة له", () => {
    expect(canTransition({ kind: "part", from: "delivered", to: "cancelled", perms: "all", request: UNPAID }).reason).toBe("final");
    expect(canTransition({ kind: "part", from: "paid", to: "paid", perms: "all", request: UNPAID }).reason).toBe("same_stage");
    expect(canTransition({ kind: "part", from: "requested", to: "shipped", perms: "all", request: UNPAID }).reason).toBe("no_rule");
  });

  it("«all» صلاحيات القائد ولا تشمل العميل", () => {
    expect(canTransition({ kind: "part", from: "paid", to: "cancelled", perms: "all", request: { ...UNPAID, payment_status: "paid" } }).ok).toBe(true);
    expect(canTransition({ kind: "part", from: "awaiting_data", to: "requested", perms: "all", request: UNPAID }).rule?.permission).toBe("approve");
  });

  it("المراحل التالية المتاحة لأزرار اللوحة", () => {
    const facts: TransitionRequestFacts = { payment_status: "paid", fulfillment: "fit", items: [PRICED_ITEM] };
    expect(nextStages({ kind: "part", from: "prep", perms: ["approve", "cancel"], request: facts })).toEqual(["install", "ready", "cancelled"]);
    expect(nextStages({ kind: "part", from: "prep", perms: ["approve"], request: { ...facts, fulfillment: "ship" } })).toEqual([]);
  });
});

describe("الشروط المسماة", () => {
  it("matched يفحص بنود القطع النشطة فقط", () => {
    const facts: TransitionRequestFacts = {
      payment_status: "paid",
      items: [
        { item_type: "labor", unit_price: 1000 },
        { item_type: "part", status: "unavailable", unit_price: null },
      ],
    };
    expect(conditionMet("matched", "part", facts)).toBe(true);
    expect(conditionMet("priced", "part", facts)).toBe(true);
  });

  it("onsite للحجز والمفاتيح والتصفية والقطعة بتركيب", () => {
    expect(conditionMet("onsite", "keys", UNPAID)).toBe(true);
    expect(conditionMet("onsite", "tasfiya", UNPAID)).toBe(true);
    expect(conditionMet("onsite", "part", { ...UNPAID, fulfillment: "fit" })).toBe(true);
    expect(conditionMet("onsite", "part", { ...UNPAID, fulfillment: "ship" })).toBe(false);
    expect(conditionMet("onsite", "tow", UNPAID)).toBe(false);
  });
});

describe("انتقالات الشحنة (الخطة القسم 7)", () => {
  it("كل الحالات لها سطر، والنهائية بلا انتقال", () => {
    for (const s of SHIPMENT_STATUSES) expect(SHIPMENT_TRANSITIONS[s]).toBeDefined();
    expect(SHIPMENT_TRANSITIONS.delivered).toEqual([]);
    expect(SHIPMENT_TRANSITIONS.returned).toEqual([]);
    expect(SHIPMENT_TRANSITIONS.lost).toEqual([]);
  });

  it("المحاولة الثانية بعد «تعذّر التسليم» مقبولة", () => {
    expect(canShipmentTransition("failed", "out_for_delivery")).toBe(true);
    expect(canShipmentTransition("failed", "in_transit")).toBe(true);
    expect(canShipmentTransition("created", "delivered")).toBe(false);
  });

  it("تعذّر ثم إعادة: من «تعذّر التسليم» إلى «خرجت للتوصيل»", () => {
    const r = applyShipmentEvent({ status: "failed", status_at: "2026-12-20T09:00:00Z" }, { at: "2026-12-21T08:00:00Z", status: "out_for_delivery" });
    expect(r).toEqual({ status: "out_for_delivery", status_at: "2026-12-21T08:00:00.000Z", changed: true, late: false, alert: null });
  });

  it("الحدث الأقدم من آخر حالة يُحفظ «متأخر» ولا يغيّرها", () => {
    const r = applyShipmentEvent({ status: "out_for_delivery", status_at: "2026-12-21T08:00:00Z" }, { at: "2026-12-20T15:00:00Z", status: "in_transit" });
    expect(r).toEqual({ status: "out_for_delivery", status_at: "2026-12-21T08:00:00.000Z", changed: false, late: true, alert: null });
  });

  it("الحدث في نفس وقت آخر حالة ليس متأخراً", () => {
    const r = applyShipmentEvent({ status: "picked_up", status_at: "2026-12-20T09:00:00Z" }, { at: "2026-12-20T09:00:00Z", status: "in_transit" });
    expect(r).toMatchObject({ changed: true, late: false, status: "in_transit" });
  });

  it("الحالة المجهولة تُحفظ خاماً وتنبّه", () => {
    expect(applyShipmentEvent({ status: "in_transit", status_at: null }, { at: "2026-12-20T09:00:00Z", status: "weird" })).toMatchObject({
      changed: false,
      alert: "unknown_status",
      status: "in_transit",
    });
    expect(applyShipmentEvent({ status: "in_transit", status_at: null }, { at: "2026-12-20T09:00:00Z", status: null }).alert).toBe("unknown_status");
  });

  it("الانتقال غير المسموح ينبّه ولا يغيّر، والنهائية لا تتغير إلا يدوياً", () => {
    expect(applyShipmentEvent({ status: "created", status_at: null }, { at: "2026-12-20T09:00:00Z", status: "delivered" })).toMatchObject({
      changed: false,
      alert: "not_allowed",
    });
    expect(applyShipmentEvent({ status: "delivered", status_at: "2026-12-20T09:00:00Z" }, { at: "2026-12-21T09:00:00Z", status: "returned" })).toMatchObject({
      changed: false,
      alert: "final",
    });
    expect(
      applyShipmentEvent({ status: "delivered", status_at: "2026-12-20T09:00:00Z" }, { at: "2026-12-21T09:00:00Z", status: "returned" }, { manual_override: true }),
    ).toMatchObject({ changed: true, status: "returned" });
  });

  it("تكرار نفس الحالة لا يغيّر شيئاً", () => {
    expect(applyShipmentEvent({ status: "in_transit", status_at: "2026-12-20T09:00:00Z" }, { at: "2026-12-20T15:00:00Z", status: "in_transit" })).toEqual({
      status: "in_transit",
      status_at: "2026-12-20T09:00:00.000Z",
      changed: false,
      late: false,
      alert: null,
    });
  });

  it("ربط حالة الناقل الخام بحالتنا", () => {
    const map = { "Out For Delivery": "out_for_delivery", Delivered: "delivered", Broken: "nonsense" };
    expect(mapCarrierStatus("Out For Delivery", map)).toBe("out_for_delivery");
    expect(mapCarrierStatus(" delivered ", map)).toBe("delivered");
    expect(mapCarrierStatus("Broken", map)).toBeNull();
    expect(mapCarrierStatus("in_transit", {})).toBe("in_transit");
    expect(mapCarrierStatus("مجهول", map)).toBeNull();
    expect(mapCarrierStatus(null, map)).toBeNull();
  });
});
