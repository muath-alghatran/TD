import { describe, expect, it } from "vitest";
import {
  carrierSchema,
  createShipmentSchema,
  declaredValueIssue,
  packageComplete,
  parseCm,
  parseGrams,
  parseHalalas,
  recordEventSchema,
} from "./shipping";

const ID = "11111111-1111-4111-8111-111111111111";
const pkg = { weight_g: 3200, photo_part_media_id: ID, photo_inside_media_id: ID, photo_closed_media_id: ID };

describe("أرقام الشحن", () => {
  it("الريال والكيلو والسنتيمتر بأرقام عربية أو لاتينية", () => {
    expect(parseHalalas("١٢٥٠")).toBe(125000);
    expect(parseHalalas("1,250.5")).toBe(125050);
    expect(parseHalalas("")).toBeNull();
    expect(parseHalalas("abc")).toBeNaN();
    expect(parseGrams("3.2")).toBe(3200);
    expect(parseGrams("0")).toBeNaN();
    expect(parseCm("70.5")).toBe(70.5);
    expect(parseCm("7x")).toBeNaN();
  });
});

describe("إنشاء الشحنة", () => {
  it("لا يُقبل بلا ناقل أو تتبع أو كرتون أو صورة", () => {
    const base = { order: "TD-12345", carrier_id: "c1", tracking_number: "T1", packages: [pkg] };
    expect(createShipmentSchema.safeParse(base).success).toBe(true);
    expect(createShipmentSchema.safeParse({ ...base, carrier_id: null }).success).toBe(false);
    expect(createShipmentSchema.safeParse({ ...base, tracking_number: null }).success).toBe(false);
    expect(createShipmentSchema.safeParse({ ...base, packages: [] }).success).toBe(false);
    expect(createShipmentSchema.safeParse({ ...base, packages: [{ ...pkg, photo_closed_media_id: "x" }] }).success).toBe(false);
    expect(createShipmentSchema.safeParse({ ...base, packages: [{ ...pkg, weight_g: 0 }] }).success).toBe(false);
    expect(createShipmentSchema.safeParse({ ...base, packages: [{ ...pkg, length_cm: 10 }] }).success).toBe(false);
  });

  it("نقل المدن يكفيه رقم وثيقة النقل، ورابط التتبع https فقط", () => {
    const base = { order: "TD-12345", carrier_name: "ناقل", transport_doc_no: "D1", packages: [pkg] };
    expect(createShipmentSchema.safeParse(base).success).toBe(true);
    expect(createShipmentSchema.safeParse({ ...base, tracking_url: "http://x.sa/1" }).success).toBe(false);
  });

  it("القيمة المصرّحة بها لا تتجاوز حد الناقل، وبلا حد لا قيد", () => {
    expect(declaredValueIssue(50000, 40000)).not.toBeNull();
    expect(declaredValueIssue(40000, 40000)).toBeNull();
    expect(declaredValueIssue(50000, null)).toBeNull();
  });

  it("الكرتون المكتمل: وزن وصور ثلاث", () => {
    expect(packageComplete({ weight_g: 100, photo_part_media_id: "a", photo_inside_media_id: "b", photo_closed_media_id: "c" })).toBe(true);
    expect(packageComplete({ weight_g: 100, photo_part_media_id: "a", photo_inside_media_id: null, photo_closed_media_id: "c" })).toBe(false);
    expect(packageComplete({ weight_g: null, photo_part_media_id: "a", photo_inside_media_id: "b", photo_closed_media_id: "c" })).toBe(false);
  });
});

describe("الأحداث والناقلون", () => {
  it("الحدث بوقت بمنطقة زمنية وحالة معروفة", () => {
    expect(recordEventSchema.safeParse({ shipment_id: ID, status: "failed", at: "2026-12-17T13:00:00+03:00" }).success).toBe(true);
    expect(recordEventSchema.safeParse({ shipment_id: ID, status: "failed", at: "2026-12-17T13:00" }).success).toBe(false);
    expect(recordEventSchema.safeParse({ shipment_id: ID, status: "teleported", at: "2026-12-17T13:00:00+03:00" }).success).toBe(false);
  });

  it("بطاقة الناقل فارغة افتراضياً، ومفتاح مجهول مرفوض", () => {
    expect(carrierSchema.safeParse({ id: "c1", name: "ناقل", kind: "direct" }).success).toBe(true);
    expect(carrierSchema.safeParse({ id: "c1", name: "ناقل", kind: "direct", card: { liability_limit: 100000 } }).success).toBe(true);
    expect(carrierSchema.safeParse({ id: "c1", name: "ناقل", kind: "direct", card: { fake: 1 } }).success).toBe(false);
    expect(carrierSchema.safeParse({ id: "c1", name: "ناقل", kind: "direct", tracking_url_template: "https://x.sa/t" }).success).toBe(false);
  });
});
