import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("مسار الرجوع بعد دخول العميل", () => {
  it("المسار الداخلي يبقى كما هو باستعلامه وهاشه", () => {
    expect(safeNext("/orders/TD-1001")).toBe("/orders/TD-1001");
    expect(safeNext("/checkout?step=2#pay")).toBe("/checkout?step=2#pay");
    expect(safeNext("/parts?q=%D8%AF%D9%8A%D9%86%D9%85%D9%88")).toBe("/parts?q=%D8%AF%D9%8A%D9%86%D9%85%D9%88");
  });

  it("الفارغ وغير النص يرجع «طلباتي»", () => {
    expect(safeNext(undefined)).toBe("/orders");
    expect(safeNext(null)).toBe("/orders");
    expect(safeNext("")).toBe("/orders");
  });

  it("الرابط الخارجي بكل صوره يُرفض", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "\\/evil.example",
      "javascript:alert(1)",
      "evil.example",
    ]) {
      expect(safeNext(bad), bad).toBe("/orders");
    }
  });

  it("محارف التحكم التي يحذفها المتصفح لا تمرر رابطاً خارجياً", () => {
    for (const bad of ["/\t/evil.example", "/\n/evil.example", "/\r/evil.example", "/ /evil.example", "/\u0000/evil.example", "/\t\t//evil.example"]) {
      expect(safeNext(bad), JSON.stringify(bad)).toBe("/orders");
    }
  });

  it("لا رجوع لصفحة الدخول نفسها", () => {
    expect(safeNext("/login")).toBe("/orders");
    expect(safeNext("/login?next=/orders")).toBe("/orders");
    expect(safeNext("/login/x")).toBe("/orders");
    expect(safeNext("/logins")).toBe("/logins");
  });

  it("النقاط في المسار تُطبَّع ولا تخرج من الموقع", () => {
    expect(safeNext("/a/../orders")).toBe("/orders");
    expect(safeNext("/../../x")).toBe("/x");
  });

  it("القيمة الطويلة جداً تُرفض", () => {
    expect(safeNext(`/${"a".repeat(600)}`)).toBe("/orders");
  });
});
