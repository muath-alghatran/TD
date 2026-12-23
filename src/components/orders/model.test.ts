import { describe, expect, it } from "vitest";
import {
  canCancelOrder,
  canCheckArrival,
  canFixAddress,
  hasDocumentKind,
  returnAvailability,
  roadProgress,
  stageNote,
  type OrderEventView,
} from "./model";

const base = { kind: "part" as const, fulfillment: "pickup" as const, cancel_reason: null };

describe("نصوص المراحل", () => {
  it("«معتمد» حسب طريقة الاستلام: لا كاش لطلب التوصيل", () => {
    expect(stageNote({ ...base, fulfillment: "ship", stage: "confirmed" })).not.toContain("كاش");
    expect(stageNote({ ...base, fulfillment: "pickup", stage: "confirmed" })).toContain("كاش");
  });

  it("«تم التسليم» لطلب القطعة المشحونة أو المستلمة بلا «القطع المركبة»", () => {
    for (const fulfillment of ["ship", "pickup", "local"] as const) {
      expect(stageNote({ ...base, fulfillment, stage: "delivered" })).not.toContain("القطع المركبة");
    }
    expect(stageNote({ kind: "booking", fulfillment: "fit", cancel_reason: null, stage: "delivered" })).toContain("القطع المركبة");
    expect(stageNote({ kind: "tow", fulfillment: null, cancel_reason: null, stage: "delivered" })).toBe("تم التسليم. وصلت سيارتك.");
  });

  it("بانتظار بيانات منك يسمي الناقص", () => {
    expect(stageNote({ ...base, stage: "awaiting_data" }, ["vin"])).toContain("رقم الهيكل");
  });
});

describe("وثيقة الصيانة (القرار 12)", () => {
  it("لما عُمل في المركز فقط", () => {
    expect(hasDocumentKind({ kind: "booking", fulfillment: "fit" })).toBe(true);
    expect(hasDocumentKind({ kind: "keys", fulfillment: "fit" })).toBe(true);
    expect(hasDocumentKind({ kind: "part", fulfillment: "fit" })).toBe(true);
    expect(hasDocumentKind({ kind: "part", fulfillment: "ship" })).toBe(false);
    expect(hasDocumentKind({ kind: "part", fulfillment: "pickup" })).toBe(false);
    expect(hasDocumentKind({ kind: "tow", fulfillment: null })).toBe(false);
  });
});

describe("المسار والأزرار", () => {
  it("طلب الشحن فيه محطة «الشحن»، وبانتظار البيانات عند محطة الطلب", () => {
    const ship = roadProgress({ kind: "part", fulfillment: "ship", stage: "shipped" });
    expect(ship.stages.map((s) => s.short)).toEqual(["الطلب", "التأكيد", "الدفع", "التجهيز", "الشحن", "التسليم"]);
    expect(ship.stages[ship.currentIndex].key).toBe("shipped");
    expect(roadProgress({ kind: "part", fulfillment: "ship", stage: "awaiting_data" }).currentIndex).toBe(0);
  });

  it("الملغي يكسر المحطة التي بلغها", () => {
    const events: OrderEventView[] = [
      { type: "stage", to_stage: "confirmed", at: "2026-12-22T09:00:00Z" },
      { type: "stage", to_stage: "cancelled", at: "2026-12-22T10:00:00Z" },
    ];
    const p = roadProgress({ kind: "part", fulfillment: "pickup", stage: "cancelled" }, events);
    expect(p.cancelled).toBe(true);
    expect(p.stages[p.currentIndex]).toMatchObject({ key: "confirmed", state: "failed" });
  });

  it("الإلغاء قبل الدفع فقط، وتصحيح العنوان للتوصيل قبل التسليم، والوصول للشحن", () => {
    expect(canCancelOrder({ stage: "confirmed", payment_status: "unpaid" })).toBe(true);
    expect(canCancelOrder({ stage: "confirmed", payment_status: "paid" })).toBe(false);
    expect(canCancelOrder({ stage: "prep", payment_status: "paid" })).toBe(false);
    expect(canFixAddress({ stage: "prep", fulfillment: "ship" })).toBe(true);
    expect(canFixAddress({ stage: "prep", fulfillment: "pickup" })).toBe(false);
    expect(canFixAddress({ stage: "shipped", fulfillment: "ship" })).toBe(false);
    expect(canCheckArrival({ stage: "shipped", fulfillment: "ship" }, false)).toBe(true);
    expect(canCheckArrival({ stage: "shipped", fulfillment: "ship" }, true)).toBe(false);
    expect(canCheckArrival({ stage: "shipped", fulfillment: "pickup" }, false)).toBe(false);
  });

  it("الإرجاع 7 أيام من التسليم، والبلاغ السريع 48 ساعة لطلب الشحن", () => {
    const order = { stage: "delivered" as const, fulfillment: "ship" as const, return_days: 7, damage_report_hours: 48, delivered_at: "2026-12-10T12:00:00Z" };
    expect(returnAvailability({ ...order, now: "2026-12-11T12:00:00Z" })).toMatchObject({ withdrawal: true, quick_damage: true, any: true });
    expect(returnAvailability({ ...order, now: "2026-12-14T12:00:00Z" })).toMatchObject({ withdrawal: true, quick_damage: false });
    expect(returnAvailability({ ...order, now: "2026-12-20T12:00:00Z" })).toMatchObject({ withdrawal: false, quick_damage: false, any: true });
    expect(returnAvailability({ ...order, stage: "shipped" as never, now: "2026-12-11T12:00:00Z" })).toMatchObject({ any: false });
  });
});
