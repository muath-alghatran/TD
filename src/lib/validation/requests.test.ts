import { describe, expect, it } from "vitest";
import { ORDER_MESSAGES_CONSENT_TEXT } from "@/components/requests/texts";
import { SERVICES } from "@/data/services";
import { buildSubmitPayload, firstRequestIssue, submitRequestSchema, type RequestCatalog, type SubmitRequestInput } from "./requests";

const CATALOG: RequestCatalog = {
  services: SERVICES.map((s) => ({ slug: s.slug, name: s.name })),
  offer: { slug: "landcruiser-2008-2015", title: "تصفية كهرباء لاندكروزر", year_from: 2008, year_to: 2015 },
  grades: [
    { key: "agency", name: "وكالة" },
    { key: "first", name: "درجة أولى" },
  ],
  keySet: { id: "toyota-land-cruiser-j200-smart", name: "طقم مفاتيح بصمة", generation_id: "toyota-land-cruiser-j200" },
  towBands: [{ key: "in_hail:0-10", label: "داخل حائل حتى 10 كم" }],
};

const VEHICLE = { vehicle_id: null, vehicle_slug: "toyota-land-cruiser", generation_id: "toyota-land-cruiser-j200", label: "تويوتا لاندكروزر 2008-2021" };
const KEY = "req-0123456789abcdef";

function parse(input: SubmitRequestInput) {
  const parsed = submitRequestSchema.safeParse(input);
  if (!parsed.success) throw new Error(firstRequestIssue(parsed.error).message);
  return parsed.data;
}

function build(input: SubmitRequestInput) {
  return buildSubmitPayload(parse(input), CATALOG);
}

describe("التحقق من المدخلات", () => {
  it("المعرّف والسيارة والموعد إلزامية برسائل النموذج", () => {
    const bad = submitRequestSchema.safeParse({ kind: "booking", idempotency_key: "x", services: ["battery"], slot_date: "2026-12-19", slot_time: "09:00", vehicle: VEHICLE });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(firstRequestIssue(bad.error)).toEqual({ message: "تعذّر الإرسال، حدّث الصفحة وجرّب مرة ثانية.", field: "idempotency_key" });

    const noVehicle = submitRequestSchema.safeParse({ kind: "booking", idempotency_key: KEY, services: ["battery"], slot_date: "2026-12-19", slot_time: "09:00", vehicle: { label: "  " } });
    expect(noVehicle.success).toBe(false);
    if (!noVehicle.success) expect(firstRequestIssue(noVehicle.error).message).toBe("اختر سيارتك أو اكتبها.");

    const badDay = submitRequestSchema.safeParse({ kind: "booking", idempotency_key: KEY, services: ["battery"], slot_date: "2026-02-30", slot_time: "09:00", vehicle: VEHICLE });
    expect(badDay.success).toBe(false);
    if (!badDay.success) expect(firstRequestIssue(badDay.error)).toEqual({ message: "اختر اليوم من التقويم.", field: "slot_date" });

    const unknownKind = submitRequestSchema.safeParse({ kind: "part", idempotency_key: KEY });
    expect(unknownKind.success).toBe(false);
  });

  it("رابط الخريطة بصيغة موقع الجهاز فقط", () => {
    const base = { kind: "tow" as const, idempotency_key: KEY, reason: "بطارية" as const, vehicle: VEHICLE };
    expect(submitRequestSchema.safeParse({ ...base, map_link: "https://maps.google.com/?q=27.523412,41.690112" }).success).toBe(true);
    expect(submitRequestSchema.safeParse({ ...base, map_link: "https://evil.example/?q=1,2" }).success).toBe(false);
    expect(submitRequestSchema.safeParse({ ...base, reason: "حادث" }).success).toBe(false);
  });
});

describe("بناء مدخل submit_order", () => {
  it("الحجز: الخدمات بأسمائها من الجدول بترتيبها، والعنوان المختصر، و«أخرى» بمشكلتها، والموافقة بنصها", () => {
    const result = build({
      kind: "booking",
      idempotency_key: KEY,
      services: ["battery", "other", "battery", "nope"],
      problem: "  صوت طقطقة من قدام  ",
      slot_date: "2026-12-19",
      slot_time: "09:30",
      vehicle: { ...VEHICLE, vehicle_id: "3F1C2A9E-1B2C-4D5E-8F90-1234567890AB" },
      notes: " السيارة تسحب ",
    });
    expect(result).toEqual({
      ok: true,
      payload: {
        idempotency_key: KEY,
        kind: "booking",
        notes: "السيارة تسحب",
        consent: { order_messages: true, text: ORDER_MESSAGES_CONSENT_TEXT },
        vehicle: { vehicle_id: "3f1c2a9e-1b2c-4d5e-8f90-1234567890ab", vehicle_slug: "toyota-land-cruiser", generation_id: "toyota-land-cruiser-j200", label: "تويوتا لاندكروزر 2008-2021" },
        service_key: "battery",
        service_label: "بطارية وخدمة أخرى",
        services: [
          { service_slug: "battery", label: "بطارية" },
          { service_slug: null, label: "أخرى" },
        ],
        problem_text: "صوت طقطقة من قدام",
        slot_date: "2026-12-19",
        slot_time: "09:30",
        details: [],
      },
    });
  });

  it("الحجز: «أخرى» بلا مشكلة كافية يُرفض، والمعرّف القديم غير UUID لا يُرسل", () => {
    expect(build({ kind: "booking", idempotency_key: KEY, services: ["other"], problem: " صوت ", slot_date: "2026-12-19", slot_time: "09:30", vehicle: VEHICLE })).toEqual({
      ok: false,
      error: "اكتب المشكلة.",
      field: "problem",
    });
    expect(build({ kind: "booking", idempotency_key: KEY, services: ["nope"], slot_date: "2026-12-19", slot_time: "09:30", vehicle: VEHICLE })).toMatchObject({
      ok: false,
      field: "services",
    });
    const legacy = build({ kind: "booking", idempotency_key: KEY, services: ["alignment"], slot_date: "2026-12-19", slot_time: "09:30", vehicle: { ...VEHICLE, vehicle_id: "g-2020" } });
    expect(legacy.ok && legacy.payload.vehicle?.vehicle_id).toBeNull();
    expect(legacy.ok && legacy.payload.problem_text).toBeNull();
  });

  it("التصفية: بند العرض بالجودة، واسم الطلب بالسنوات، والجودة في التفاصيل", () => {
    const result = build({ kind: "tasfiya", idempotency_key: KEY, offer: "landcruiser-2008-2015", grade: "agency", slot_date: "2026-12-19", slot_time: "16:00", vehicle: VEHICLE });
    expect(result).toMatchObject({
      ok: true,
      payload: {
        kind: "tasfiya",
        service_key: "landcruiser-2008-2015",
        service_label: "تصفية كهرباء لاندكروزر 2008-2015",
        items: [{ item_type: "tasfiya", item_ref: "landcruiser-2008-2015", grade: "agency", quantity: 1 }],
        details: [{ label: "الجودة", value: "وكالة" }],
        slot_date: "2026-12-19",
        slot_time: "16:00",
      },
    });
    expect(build({ kind: "tasfiya", idempotency_key: KEY, offer: "accord-2013-2017", grade: "agency", slot_date: "2026-12-19", slot_time: "16:00", vehicle: VEHICLE })).toMatchObject({ ok: false, field: "offer" });
    expect(build({ kind: "tasfiya", idempotency_key: KEY, offer: "landcruiser-2008-2015", grade: "gold", slot_date: "2026-12-19", slot_time: "16:00", vehicle: VEHICLE })).toMatchObject({ ok: false, field: "grade" });
  });

  it("المفاتيح: الطقم المختار باسمه وجيله، و«ما أعرف» بلا طقم، والاستلام برمجة في المركز", () => {
    const set = build({ kind: "keys", idempotency_key: KEY, key_set: "toyota-land-cruiser-j200-smart", vehicle: { ...VEHICLE, generation_id: null } });
    expect(set).toMatchObject({
      ok: true,
      payload: {
        kind: "keys",
        vehicle: { generation_id: "toyota-land-cruiser-j200" },
        service_key: "toyota-land-cruiser-j200-smart",
        service_label: "طقم مفاتيح بصمة",
        items: [{ item_type: "key_set", item_ref: "toyota-land-cruiser-j200-smart", quantity: 1 }],
        details: [{ label: "الاستلام", value: "برمجة في المركز" }],
      },
    });
    const unsure = build({ kind: "keys", idempotency_key: KEY, key_set: null, unknown: "unsure", vehicle: VEHICLE });
    expect(unsure).toMatchObject({
      ok: true,
      payload: {
        service_key: "key-set-unknown",
        service_label: "طقم مفاتيح",
        items: [{ item_type: "key_set", item_ref: null, quantity: 1, label: "طقم مفاتيح" }],
        details: [
          { label: "نوع الطقم", value: "ما أعرف، حددوه لي" },
          { label: "الاستلام", value: "برمجة في المركز" },
        ],
      },
    });
    const none = build({ kind: "keys", idempotency_key: KEY, key_set: null, unknown: "none", vehicle: VEHICLE });
    expect(none.ok && none.payload.details?.[0]).toEqual({ label: "نوع الطقم", value: "نحدده ونأكده لك" });
    expect(build({ kind: "keys", idempotency_key: KEY, key_set: null, vehicle: VEHICLE })).toMatchObject({ ok: false, field: "key_set" });
    expect(build({ kind: "keys", idempotency_key: KEY, key_set: "toyota-camry-xv70-smart", vehicle: VEHICLE })).toMatchObject({ ok: false, field: "key_set" });
  });

  it("السطحة: السبب والموقع والخريطة، والشريحة من جدول القائد أو بلا شريحة", () => {
    const result = build({
      kind: "tow",
      idempotency_key: KEY,
      reason: "ما تشتغل",
      location: " حي النقرة ",
      map_link: "https://maps.google.com/?q=27.523412,41.690112",
      band: "in_hail:0-10",
      vehicle: VEHICLE,
    });
    expect(result).toMatchObject({
      ok: true,
      payload: {
        kind: "tow",
        service_key: "tow",
        service_label: "طلب سطحة",
        items: [{ item_type: "tow", item_ref: "in_hail:0-10", quantity: 1, label: "طلب سطحة" }],
        details: [
          { label: "المشكلة", value: "ما تشتغل" },
          { label: "الموقع", value: "حي النقرة" },
          { label: "الموقع على الخريطة", value: "https://maps.google.com/?q=27.523412,41.690112" },
          { label: "المسافة", value: "داخل حائل حتى 10 كم" },
        ],
      },
    });
    const noBand = build({ kind: "tow", idempotency_key: KEY, reason: "بطارية", location: "حي المنتزه", vehicle: VEHICLE });
    expect(noBand.ok && noBand.payload.items).toEqual([{ item_type: "tow", item_ref: null, quantity: 1, label: "طلب سطحة" }]);
    expect(build({ kind: "tow", idempotency_key: KEY, reason: "بطارية", location: "  ", vehicle: VEHICLE })).toEqual({ ok: false, error: "حدّد موقعك أو اكتبه.", field: "location" });
    expect(build({ kind: "tow", idempotency_key: KEY, reason: "بطارية", location: "حي", band: "out:999", vehicle: VEHICLE })).toMatchObject({ ok: false, field: "band" });
  });
});
