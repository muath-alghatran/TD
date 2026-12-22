import { describe, expect, it } from "vitest";
import { scrubAnalyticsEvent, scrubAnalyticsUrl } from "./analytics-path";

describe("حذف الرموز من روابط القياس", () => {
  it("رمز الفاتورة والتحقق والتقييم", () => {
    expect(scrubAnalyticsUrl("https://td.example/invoice/abc123def")).toBe("https://td.example/invoice/:token");
    expect(scrubAnalyticsUrl("/verify/9f8e7d")).toBe("/verify/:token");
    expect(scrubAnalyticsUrl("https://td.example/review/Zx9?utm=1#top")).toBe("https://td.example/review/:token");
  });

  it("معرّف الطلب وما تحته", () => {
    expect(scrubAnalyticsUrl("https://td.example/orders/7c1e-22")).toBe("https://td.example/orders/:id");
    expect(scrubAnalyticsUrl("/orders/7c1e-22/document")).toBe("/orders/:id/document");
  });

  it("الصفحات الأخرى كما هي", () => {
    for (const url of ["https://td.example/", "/orders", "/parts/battery", "https://td.example/booking", "/invoice", "/orders/"]) {
      expect(scrubAnalyticsUrl(url), url).toBe(url);
    }
  });

  it("الاستعلام والجزء لا يُرسلان: رمز في ‎?next=‎ ونص البحث وبيانات الحجز", () => {
    expect(scrubAnalyticsUrl("https://td.example/login?next=/invoice/abc123def")).toBe("https://td.example/login");
    expect(scrubAnalyticsUrl("/login?next=%2Forders%2F7c1e-22")).toBe("/login");
    expect(scrubAnalyticsUrl("https://td.example/booking?service=other&note=x")).toBe("https://td.example/booking");
    expect(scrubAnalyticsUrl("/parts?q=abc#dg-z7")).toBe("/parts");
  });

  it("الحدث يبقي حقوله ويبدّل الرابط", () => {
    expect(scrubAnalyticsEvent({ type: "pageview" as const, url: "/verify/abc" })).toEqual({ type: "pageview", url: "/verify/:token" });
  });
});
