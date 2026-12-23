import { describe, expect, it } from "vitest";
import { creditNoteSchema, parsePaymentsFilters, parseRangeParams, parseSarToHalalas, submitClosingSchema } from "./accounting";

const NOW = new Date("2026-12-22T10:00:00Z");

describe("المبلغ بالريال", () => {
  it("لاتيني وعربي وهللتان", () => {
    expect(parseSarToHalalas("350")).toBe(35000);
    expect(parseSarToHalalas("١٢٥٫٥٠")).toBe(12550);
    expect(parseSarToHalalas("")).toBeNull();
    expect(parseSarToHalalas("12.345")).toBeNaN();
    expect(parseSarToHalalas("-5")).toBeNaN();
    expect(parseSarToHalalas("abc")).toBeNaN();
  });
});

describe("المدخلات", () => {
  it("إغلاق الكاش: هللات صحيحة وغير سالبة", () => {
    expect(submitClosingSchema.safeParse({ day: "2026-12-22", counted: 35000 }).success).toBe(true);
    expect(submitClosingSchema.safeParse({ day: "2026-12-22", counted: -1 }).success).toBe(false);
    expect(submitClosingSchema.safeParse({ day: "2026-12-22", counted: 10.5 }).success).toBe(false);
    expect(submitClosingSchema.safeParse({ day: "22/12", counted: 5 }).success).toBe(false);
  });
  it("الإشعار الدائن بسبب مكتوب", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(creditNoteSchema.safeParse({ invoice_id: id, reason: "  " }).success).toBe(false);
    expect(creditNoteSchema.safeParse({ invoice_id: id, reason: "خطأ في البند" }).success).toBe(true);
  });
});

describe("فلاتر الرابط", () => {
  it("الافتراضي اليوم بتوقيت الرياض، وتبديل المدى المقلوب، وقيم مجهولة تُهمل", () => {
    expect(parsePaymentsFilters({}, NOW)).toMatchObject({ from: "2026-12-22", to: "2026-12-22", method: null, unreconciled: false });
    const f = parsePaymentsFilters({ from: "2026-12-20", to: "2026-12-10", method: "bitcoin", kind: "refund", unreconciled: "1" }, NOW);
    expect(f).toMatchObject({ from: "2026-12-10", to: "2026-12-20", method: null, kind: "refund", unreconciled: true });
  });
  it("المدى الافتراضي آخر 30 يوماً وحده 400", () => {
    expect(parseRangeParams({}, 30, NOW)).toEqual({ from: "2026-11-23", to: "2026-12-22" });
    expect(parseRangeParams({ from: "2020-01-01", to: "2026-12-22" }, 30, NOW).from).toBe("2025-11-17");
  });
});
