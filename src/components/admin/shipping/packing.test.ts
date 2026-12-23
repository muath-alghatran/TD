import { describe, expect, it } from "vitest";
import { activeShippingTab } from "./ShippingTabs";
import { attentionReason, kgText } from "./labels";
import { packingForItems, packingGuidanceFor } from "./packing";

describe("إرشاد التغليف", () => {
  it("حسب نوع القطعة، وما لا إرشاد له يرجع null", () => {
    expect(packingGuidanceFor("ac_condenser")).toMatch(/زعانف/);
    expect(packingGuidanceFor("alternator")).toMatch(/الأطراف/);
    expect(packingGuidanceFor("ac_compressor")).toMatch(/واقفاً/);
    expect(packingGuidanceFor("oil_filter")).toBeNull();
    expect(packingGuidanceFor(null)).toBeNull();
  });
  it("بلا تكرار لنفس البند", () => {
    const out = packingForItems([
      { label: "شمعة", part_key: "headlamp" },
      { label: "شمعة", part_key: "headlamp" },
      { label: "فلتر", part_key: "oil_filter" },
    ]);
    expect(out).toHaveLength(1);
  });
});

describe("تسميات الشحن", () => {
  it("سبب التدخل يقول الخطوة التالية", () => {
    expect(attentionReason("arrival_incomplete").title).toContain("ناقص");
    expect(attentionReason("shipment_lost").next).toContain("مطالبة");
  });
  it("الوزن بالكيلو", () => {
    expect(kgText(3200)).toBe("3.2 كجم");
    expect(kgText(5000)).toBe("5 كجم");
    expect(kgText(null)).toBe("—");
  });
  it("التبويب الحالي من المسار", () => {
    expect(activeShippingTab("/shipping")).toBe("shipments");
    expect(activeShippingTab("/shipping/inventory")).toBe("inventory");
    expect(activeShippingTab("/shipping/attention")).toBe("attention");
  });
});
