import { describe, expect, it } from "vitest";
import { DEFAULT_CALENDAR } from "@/lib/domain/working-hours";
import {
  availableActions,
  documentApplies,
  type OrderActionFacts,
} from "./actions";
import {
  buildKashfiya,
  emptyKashfiyaForm,
  kashfiyaToForm,
  parseAngle,
} from "./kashfiya";
import {
  composeApprovalMessage,
  customerWhatsAppLink,
  customerWhatsAppNumber,
} from "./message";
import { daysRangeText, promiseLines } from "./promise";
import { FIXED_PAYMENT_LINE } from "./templates";

const BODY = "هلا {name}، {service}\nالمبلغ: {amount} ر.س ({paymentType}).";

describe("composeApprovalMessage", () => {
  const base = {
    templateBody: BODY,
    name: "سعد",
    service: "دينمو",
    payment_type: "full" as const,
    amount: 45000,
    total: 45000,
    date: null,
    time: null,
    items: [
      { label: "دينمو", quantity: 1, unit_price: 40000, grade_name: "وكالة" },
    ],
    shipping_fee: 5000,
    siteUrl: "https://example.test/",
  };
  it("يجمع البنود والرسوم والإجمالي وروابط السياسات والسطر الثابت", () => {
    const text = composeApprovalMessage({
      ...base,
      removed: ["مضخة"],
      promiseLine: "الوعد: 3 أيام عمل.",
      cutoffLine: "ساعة القطع 11:30.",
    });
    expect(text).toContain("المبلغ: 450 ر.س (المبلغ كامل)");
    expect(text).toContain("- دينمو (وكالة): 400 ر.س");
    expect(text).toContain("رسوم الشحن: 50 ر.س");
    expect(text).toContain("ما توفر وحذفناه من الطلب: مضخة");
    expect(text).toContain("https://example.test/shipping-policy");
    expect(text).toContain("https://example.test/returns");
    expect(text).toContain(FIXED_PAYMENT_LINE);
    expect(text).toContain("ساعة القطع 11:30.");
  });
  it("الكاش في المركز بلا سطر الدفع الثابت", () => {
    expect(
      composeApprovalMessage({ ...base, payment_type: "cash" }),
    ).not.toContain(FIXED_PAYMENT_LINE);
  });
  it("بند بلا سعر يُكتب «السعر بعد التأكيد»", () => {
    expect(
      composeApprovalMessage({
        ...base,
        items: [{ label: "قطعة", quantity: 1, unit_price: null }],
      }),
    ).toContain("السعر بعد التأكيد");
  });
});

describe("wa.me", () => {
  it("يطبّع جوال العميل", () => {
    expect(customerWhatsAppNumber("0500000001")).toBe("966500000001");
    expect(customerWhatsAppNumber("+966 50 000 0001")).toBe("966500000001");
    expect(customerWhatsAppNumber("٠٥٠٠٠٠٠٠٠١")).toBe("966500000001");
    expect(customerWhatsAppLink("0500000001", "هلا")).toBe(
      `https://wa.me/966500000001?text=${encodeURIComponent("هلا")}`,
    );
  });
});

describe("promiseLines", () => {
  const now = new Date("2026-12-23T06:00:00Z"); // الأربعاء 09:00 بتوقيت الرياض
  it("تسقط الأسطر الناقصة بدل اختراعها", () => {
    const r = promiseLines({
      days_min: null,
      days_max: null,
      originName: null,
      pickupTime: null,
      prepHours: null,
      calendar: DEFAULT_CALENDAR,
      now,
    });
    expect(r.promiseLine).toBeNull();
    expect(r.cutoffLine).toBeNull();
  });
  it("ساعة القطع من موعد الاستلام ناقص التجهيز", () => {
    const r = promiseLines({
      days_min: 2,
      days_max: 3,
      originName: "حائل",
      pickupTime: "16:30",
      prepHours: 1,
      calendar: DEFAULT_CALENDAR,
      now,
    });
    expect(r.cutoff).toBe("11:30");
    expect(r.promiseLine).toContain("من 2 إلى 3 أيام عمل");
    expect(r.promiseLine).toContain("حائل");
    expect(r.expectedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("daysRangeText", () => {
    expect(daysRangeText(3, 3)).toBe("3 أيام عمل");
    expect(daysRangeText(1, 1)).toBe("يوم عمل");
  });
});

describe("kashfiya", () => {
  it("تتجاهل الفارغ وتحفظ الكهرباء وزوايا الميزان بتحقق", () => {
    const form = emptyKashfiyaForm();
    form.electrical[0] = { label: "صحة البطارية", before: "71%", after: "80%" };
    form.alignment["front-left"].camber = {
      before: "-1.4",
      after: "-0.5",
      min: "-1",
      max: "0",
    };
    form.alignment["front-left"].toe = {
      before: "٠٫٣",
      after: "0.1",
      min: "-0.2",
      max: "0.2",
    };
    const built = buildKashfiya(form, { electrical: true, alignment: true });
    expect(built.issues).toEqual([]);
    expect(built.kashfiya.electrical_readings).toEqual([
      { label: "صحة البطارية", before: "71%", after: "80%" },
    ]);
    expect(built.kashfiya.alignment_readings).toHaveLength(1);
    expect(built.kashfiya.photos).toHaveLength(2);
    expect(
      kashfiyaToForm(built.kashfiya).alignment["front-left"].toe.before,
    ).toBe("0.3");
  });
  it("المدى المقلوب والناقص أخطاء", () => {
    const form = emptyKashfiyaForm();
    form.alignment["rear-left"].camber = {
      before: "1",
      after: "1",
      min: "2",
      max: "1",
    };
    form.alignment["rear-left"].toe = {
      before: "1",
      after: "",
      min: "0",
      max: "2",
    };
    const { issues } = buildKashfiya(form, {
      electrical: false,
      alignment: true,
    });
    expect(issues.map((i) => i.path)).toEqual([
      "alignment.rear-left.camber",
      "alignment.rear-left.toe",
    ]);
  });
  it("parseAngle", () => {
    expect(parseAngle("")).toBeNull();
    expect(parseAngle("−1.5°")).toBe(-1.5);
    expect(parseAngle("abc")).toBeUndefined();
  });
});

describe("availableActions", () => {
  const facts = (over: Partial<OrderActionFacts>): OrderActionFacts => ({
    kind: "part",
    stage: "requested",
    payment_status: "unpaid",
    payment_type: null,
    fulfillment: "ship",
    has_unpriced: false,
    items: [
      {
        item_type: "part",
        status: "active",
        unit_price: 100,
        matched_at: null,
      },
    ],
    has_customer_shipment: false,
    has_invoice: false,
    has_paid_amount: false,
    ...over,
  });
  const keys = (list: { key: string }[]) => list.map((a) => a.key);

  it("اعتمد معطّل ببند بلا سعر", () => {
    const a = availableActions(facts({ has_unpriced: true }), "all").find(
      (x) => x.key === "approve",
    );
    expect(a?.enabled).toBe(false);
    expect(a?.reason).toContain("القائد");
  });
  it("الاسترداد لا يظهر بلا صلاحيته ويظهر بها", () => {
    const f = facts({
      stage: "paid",
      payment_status: "paid",
      has_paid_amount: true,
    });
    expect(
      keys(
        availableActions(f, ["approve", "confirm_payment", "cancel", "ship"]),
      ),
    ).not.toContain("refund");
    expect(keys(availableActions(f, ["refund"]))).toContain("refund");
  });
  it("الشحن يحتاج مطابقة", () => {
    const f = facts({ stage: "prep", payment_status: "paid" });
    const ship = availableActions(f, ["ship"]).find((a) => a.key === "ship");
    expect(ship?.enabled).toBe(false);
    expect(ship?.reason).toBeTruthy();
  });
  it("إجراء أساسي واحد", () => {
    const list = availableActions(facts({}), "all");
    expect(list.filter((a) => a.primary)).toHaveLength(1);
  });
  it("الوثيقة لما عُمل في المركز عدا السطحة", () => {
    expect(documentApplies("booking", null)).toBe(true);
    expect(documentApplies("tow", null)).toBe(false);
    expect(documentApplies("part", "ship")).toBe(false);
    expect(documentApplies("part", "fit")).toBe(true);
  });
});
