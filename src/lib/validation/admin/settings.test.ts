import { describe, expect, it } from "vitest";
import {
  alertsGroupSchema,
  bookingGroupSchema,
  deliveryGroupSchema,
  firstSettingsIssue,
  hoursGroupSchema,
  parseNumberInput,
  parseSarField,
  returnsGroupSchema,
  seasonsGroupSchema,
  sarFieldOf,
  vatGroupSchema,
  weightGroupSchema,
} from "./settings";

const periods = [
  { key: "morning", name: "ص", from: "09:00", to: "12:00" },
  { key: "evening", name: "م", from: "16:00", to: "19:30" },
];

describe("الأرقام من نص الحقل", () => {
  it("لاتينية وعربية وفارغ وخطأ", () => {
    expect(parseNumberInput("12")).toBe(12);
    expect(parseNumberInput("١٢٫٥")).toBe(12.5);
    expect(parseNumberInput("  ")).toBeNull();
    expect(parseNumberInput("abc")).toBeNaN();
    expect(parseSarField("1,250.5")).toBe(125_050);
    expect(parseSarField("")).toBeNull();
    expect(parseSarField("x")).toBeNaN();
    expect(sarFieldOf(125_050)).toBe("1250.50");
    expect(sarFieldOf(null)).toBe("");
  });
});

describe("الدوام والعطل", () => {
  it("يقبل فترتين ويرتّبهما، ويرتّب العطل", () => {
    const r = hoursGroupSchema.safeParse({ hours: { closed_weekdays: [5, 5], periods }, holidays: [{ date: "2027-03-01", name: "ب" }, { date: "2027-02-22", name: "أ" }] });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.hours.closed_weekdays).toEqual([5]);
      expect(r.data.holidays.map((h) => h.date)).toEqual(["2027-02-22", "2027-03-01"]);
    }
  });
  it("يرفض النهاية قبل البداية والتداخل والتاريخ المكرر والتاريخ الوهمي", () => {
    const bad = (hours: unknown, holidays: unknown = []) => hoursGroupSchema.safeParse({ hours, holidays });
    expect(bad({ closed_weekdays: [], periods: [{ key: "a", name: "x", from: "12:00", to: "09:00" }] }).success).toBe(false);
    expect(bad({ closed_weekdays: [], periods: [{ key: "a", name: "x", from: "09:00", to: "13:00" }, { key: "b", name: "y", from: "12:00", to: "15:00" }] }).success).toBe(false);
    expect(bad({ closed_weekdays: [9], periods }).success).toBe(false);
    expect(bad({ closed_weekdays: [], periods }, [{ date: "2027-02-22", name: "أ" }, { date: "2027-02-22", name: "ب" }]).success).toBe(false);
    expect(bad({ closed_weekdays: [], periods }, [{ date: "2027-02-31", name: "أ" }]).success).toBe(false);
    const e = hoursGroupSchema.safeParse({ hours: { closed_weekdays: [], periods: [{ key: "a", name: "x", from: "25:00", to: "26:00" }] }, holidays: [] });
    if (!e.success) expect(firstSettingsIssue(e.error).message).toMatch(/[\u0600-\u06FF]/);
  });
});

describe("بقية المجموعات", () => {
  it("الحجز: السعة والمهل", () => {
    const ok = { slot_capacity: { alignment: null, electrical: 3 }, outside_hours_offset_hours: 2, reply_window_hours: 12, payment_window_hours: 12 };
    expect(bookingGroupSchema.safeParse(ok).success).toBe(true);
    expect(bookingGroupSchema.safeParse({ ...ok, reply_window_hours: 0 }).success).toBe(false);
    expect(bookingGroupSchema.safeParse({ ...ok, slot_capacity: { alignment: 0, electrical: null } }).success).toBe(false);
  });
  it("التوصيل: حد الشحن المجاني هللات", () => {
    const ok = { city_delivery_enabled: true, local_delivery_enabled: false, vin_required_for_delivery: true, free_shipping_threshold: null, vin_exempt_types: ["alternator"] };
    expect(deliveryGroupSchema.safeParse(ok).success).toBe(true);
    expect(deliveryGroupSchema.safeParse({ ...ok, free_shipping_threshold: -1 }).success).toBe(false);
    expect(deliveryGroupSchema.safeParse({ ...ok, vin_exempt_types: ["Bad Key"] }).success).toBe(false);
  });
  it("الضريبة: مسجّل يحتاج رقماً صحيحاً", () => {
    expect(vatGroupSchema.safeParse({ mode: "unregistered", vat_number: null, deregistration_effective_date: null }).success).toBe(true);
    expect(vatGroupSchema.safeParse({ mode: "registered", vat_number: null, deregistration_effective_date: null }).success).toBe(false);
    expect(vatGroupSchema.safeParse({ mode: "registered", vat_number: "123", deregistration_effective_date: null }).success).toBe(false);
    expect(vatGroupSchema.safeParse({ mode: "registered", vat_number: "300000000000003", deregistration_effective_date: "2027-03-01" }).success).toBe(true);
    expect(vatGroupSchema.safeParse({ mode: "registered", vat_number: "300000000000003", deregistration_effective_date: "غد" }).success).toBe(false);
  });
  it("الإرجاع والتعويض والوزن والتنبيهات", () => {
    const r = { return_days: 7, damage_report_hours: 48, stale_shipment_days: 3, late_credit: { enabled: false, amount: null } };
    expect(returnsGroupSchema.safeParse(r).success).toBe(true);
    expect(returnsGroupSchema.safeParse({ ...r, late_credit: { enabled: true, amount: null } }).success).toBe(false);
    const w = { volumetric_divisor: 5000, weight_rounding_kg: 1, max_parcel_kg: 30, cutoff_prep_hours: { hail: null, riyadh: 2 } };
    expect(weightGroupSchema.safeParse(w).success).toBe(true);
    expect(weightGroupSchema.safeParse({ ...w, volumetric_divisor: 10 }).success).toBe(false);
    const a = { margin_alert_percent: null, quiet_hours: { from: "22:00", to: "08:00" }, istimara_retention_days: 30 };
    expect(alertsGroupSchema.safeParse(a).success).toBe(true);
    expect(alertsGroupSchema.safeParse({ ...a, quiet_hours: { from: "22:00", to: "22:00" } }).success).toBe(false);
    expect(alertsGroupSchema.safeParse({ ...a, margin_alert_percent: 100 }).success).toBe(false);
  });
  it("المواسم: ترتيب وتداخل ونهاية قبل البداية، وتنظيف الأيام الصفرية", () => {
    const s = (from: string, to: string, extra: Record<string, number> = {}) => ({ from, to, extra_days: extra, paused_cities: [], note: "", hours: null });
    const ok = seasonsGroupSchema.safeParse({ seasons: [s("2027-03-10", "2027-03-20", { z1: 2, z2: 0 }), s("2027-02-01", "2027-02-10")] });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.seasons[0].from).toBe("2027-02-01");
      expect(ok.data.seasons[1].extra_days).toEqual({ z1: 2 });
    }
    expect(seasonsGroupSchema.safeParse({ seasons: [s("2027-03-10", "2027-03-01")] }).success).toBe(false);
    expect(seasonsGroupSchema.safeParse({ seasons: [s("2027-03-01", "2027-03-10"), s("2027-03-10", "2027-03-20")] }).success).toBe(false);
  });
});
