import { describe, expect, it } from "vitest";
import {
  countViews,
  isOrderViewKey,
  ORDER_QUEUES,
  ORDER_VIEW_KEYS,
  orderPath,
  orderSearchText,
  ordersViewPath,
  queueByKey,
  stateToView,
  viewToState,
  type QueueFacts,
} from "./views";

function facts(patch: Partial<QueueFacts>): QueueFacts {
  return {
    stage: "requested",
    payment_status: "unpaid",
    payment_type: null,
    awaiting_pricing: false,
    submitted_today: false,
    ...patch,
  };
}

const queuesOf = (row: QueueFacts) =>
  ORDER_QUEUES.filter((q) => q.test(row)).map((q) => q.key);

describe("طوابير العمل", () => {
  it("مفاتيح ‎?view=‎ الثابتة كلها طوابير معرّفة", () => {
    expect([...ORDER_VIEW_KEYS]).toEqual([
      "new",
      "awaiting_approval",
      "awaiting_pricing",
      "awaiting_payment",
      "to_prepare",
      "with_carrier",
      "ready",
    ]);
    for (const key of ORDER_VIEW_KEYS)
      expect(queueByKey(key).label.length).toBeGreaterThan(2);
    expect(isOrderViewKey("new")).toBe(true);
    expect(isOrderViewKey("delivered")).toBe(false);
    expect(isOrderViewKey(null)).toBe(false);
  });

  it("قبل الاعتماد: بانتظار الاعتماد أو تسعير القائد لا الاثنان، و«جديد اليوم» فوقهما", () => {
    expect(queuesOf(facts({}))).toEqual(["awaiting_approval"]);
    expect(queuesOf(facts({ awaiting_pricing: true }))).toEqual([
      "awaiting_pricing",
    ]);
    expect(queuesOf(facts({ submitted_today: true }))).toEqual([
      "new",
      "awaiting_approval",
    ]);
    expect(
      queuesOf(
        facts({
          stage: "awaiting_data",
          awaiting_pricing: true,
          submitted_today: true,
        }),
      ),
    ).toEqual(["new", "awaiting_pricing", "awaiting_data"]);
  });

  it("المعتمد: بانتظار الدفع إلا الكاش في المركز والمدفوع فهما للتجهيز", () => {
    expect(
      queuesOf(facts({ stage: "confirmed", payment_type: "full" })),
    ).toEqual(["awaiting_payment"]);
    expect(
      queuesOf(
        facts({
          stage: "confirmed",
          payment_type: "full",
          payment_status: "expired",
        }),
      ),
    ).toEqual(["awaiting_payment"]);
    expect(
      queuesOf(facts({ stage: "confirmed", payment_type: "cash" })),
    ).toEqual(["to_prepare"]);
    expect(
      queuesOf(
        facts({
          stage: "confirmed",
          payment_type: "deposit",
          payment_status: "paid",
        }),
      ),
    ).toEqual(["to_prepare"]);
    expect(queuesOf(facts({ stage: "paid", payment_status: "paid" }))).toEqual([
      "to_prepare",
    ]);
    expect(queuesOf(facts({ stage: "prep", payment_status: "paid" }))).toEqual([
      "to_prepare",
    ]);
  });

  it("باقي المراحل طابور واحد لكل مرحلة", () => {
    expect(queuesOf(facts({ stage: "install" }))).toEqual(["install"]);
    expect(queuesOf(facts({ stage: "ready" }))).toEqual(["ready"]);
    expect(queuesOf(facts({ stage: "shipped" }))).toEqual(["with_carrier"]);
    expect(
      queuesOf(facts({ stage: "delivered", submitted_today: true })),
    ).toEqual(["delivered"]);
    expect(queuesOf(facts({ stage: "cancelled" }))).toEqual(["cancelled"]);
  });

  it("countViews يعدّ العروض الثابتة من الصفوف نفسها", () => {
    const counts = countViews([
      facts({ submitted_today: true }),
      facts({ awaiting_pricing: true }),
      facts({ stage: "confirmed", payment_type: "full" }),
      facts({ stage: "paid", payment_status: "paid" }),
      facts({ stage: "shipped" }),
      facts({ stage: "ready" }),
      facts({ stage: "delivered" }),
    ]);
    expect(counts).toEqual({
      new: 1,
      awaiting_approval: 1,
      awaiting_pricing: 1,
      awaiting_payment: 1,
      to_prepare: 1,
      with_carrier: 1,
      ready: 1,
    });
  });
});

describe("‎?view=‎ وحالة الجدول", () => {
  it("المفتاح الثابت يصير شريحة المرحلة وحدها، والمجهول القائمة كلها", () => {
    expect(viewToState("awaiting_payment")).toEqual({
      filters: { stage: "awaiting_payment" },
      q: "",
      sort: null,
    });
    expect(viewToState("nope")).toEqual({ filters: {}, q: "", sort: null });
    expect(viewToState(undefined)).toEqual({ filters: {}, q: "", sort: null });
  });

  it("الحالة ترجع لمفتاحها فقط حين تكون شريحته وحدها بلا بحث", () => {
    expect(stateToView({ filters: { stage: "ready" }, q: "" })).toBe("ready");
    expect(stateToView({ filters: { stage: "ready" }, q: "  " })).toBe("ready");
    expect(
      stateToView({ filters: { stage: "ready", kind: "part" }, q: "" }),
    ).toBeNull();
    expect(stateToView({ filters: { stage: "ready" }, q: "كامري" })).toBeNull();
    expect(stateToView({ filters: { stage: "delivered" }, q: "" })).toBeNull();
    expect(stateToView({ filters: {}, q: "" })).toBeNull();
  });

  it("المسارات داخل اللوحة", () => {
    expect(ordersViewPath("new")).toBe("/orders?view=new");
    expect(ordersViewPath(null)).toBe("/orders");
    expect(orderPath("TD-00042")).toBe("/orders/TD-00042");
  });

  it("نص البحث فيه الرمز برقمه وحده والجوال كما يراه الموظف", () => {
    const text = orderSearchText({
      code: "TD-00042",
      customer_name: "سعد",
      vehicle_label: "تويوتا كامري",
      service_label: "دينمو",
      city_name: "جازان",
      phone_search: "567",
    });
    expect(text).toContain("TD-00042");
    expect(text.split(" ")).toContain("42");
    expect(text).toContain("جازان");
    expect(text).toContain("567");
  });
});
