import { describe, expect, it } from "vitest";
import { PRICES_TABS, activePricesTab } from "./tabs";

describe("تبويبات قسم الأسعار", () => {
  it("بترتيب البرومت: القطع، شغل اليد، المفاتيح والتصفية، السطحة، الشحن، طلبات التسعير، Excel، ثم التكلفة والضمان", () => {
    expect(PRICES_TABS.map((t) => t.label)).toEqual(["القطع", "شغل اليد", "المفاتيح والتصفية", "السطحة", "الشحن", "طلبات التسعير", "Excel", "التكلفة والهامش", "الضمان"]);
    expect(PRICES_TABS.find((t) => t.key === "fees")?.path).toBe("/prices/fees");
    expect(PRICES_TABS.find((t) => t.key === "excel")?.path).toBe("/prices/excel");
    expect(new Set(PRICES_TABS.map((t) => t.path)).size).toBe(PRICES_TABS.length);
  });

  it("التبويب الحالي من المسار: صفحة القطعة تحت القطع، وصفحات الوكيل الآخر تحت تبويبيها", () => {
    expect(activePricesTab("/prices")).toBe("parts");
    expect(activePricesTab("/prices/")).toBe("parts");
    expect(activePricesTab("/prices/parts/alternator")).toBe("parts");
    expect(activePricesTab("/prices/labor")).toBe("labor");
    expect(activePricesTab("/prices/keys?q=x")).toBe("keys");
    expect(activePricesTab("/prices/tow")).toBe("tow");
    expect(activePricesTab("/prices/fees")).toBe("fees");
    expect(activePricesTab("/prices/fees/zones/test-north")).toBe("fees");
    expect(activePricesTab("/prices/requests")).toBe("requests");
    expect(activePricesTab("/prices/excel/import")).toBe("excel");
    expect(activePricesTab("/prices/costs")).toBe("costs");
    expect(activePricesTab("/prices/warranty#x")).toBe("warranty");
    expect(activePricesTab("/prices/unknown")).toBe("parts");
    expect(activePricesTab("/orders")).toBe("parts");
  });
});
