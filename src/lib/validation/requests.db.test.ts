/**
 * مدخلات الحجز والتصفية والمفاتيح والسطحة كما يبنيها buildSubmitPayload تمر في submit_order على قاعدة
 * PGlite بنفس الترحيلات وبيانات الاختبار: الطلب «تحت المراجعة» ببنوده وأسعارها من جدول القائد، ونفس
 * المعرّف يرجع نفس الطلب، والموافقة تُحفظ بنصها.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ORDER_MESSAGES_CONSENT_TEXT } from "@/components/requests/texts";
import { SERVICES } from "@/data/services";
import { createLocalExecutor } from "@/lib/db/exec/local";
import { eq, type Actor } from "@/lib/db/exec/types";
import { LOCAL_TEST_PHONES, authPhone, localTestUserId } from "@/lib/db/local/fixtures";
import { bootLocalDb, type LocalDb } from "@/lib/db/local/instance";
import { addCalendarDays, riyadhDate, weekdayOf } from "@/lib/domain/working-hours";
import { buildSubmitPayload, submitRequestSchema, type RequestCatalog, type SubmitRequestInput } from "./requests";

const CATALOG: RequestCatalog = {
  services: SERVICES.map((s) => ({ slug: s.slug, name: s.name })),
  offer: { slug: "landcruiser-2008-2015", title: "تصفية كهرباء لاندكروزر", year_from: 2008, year_to: 2015 },
  grades: [
    { key: "agency", name: "وكالة" },
    { key: "first", name: "درجة أولى" },
  ],
  keySet: { id: "toyota-land-cruiser-j200-smart", name: "طقم مفاتيح بصمة", generation_id: "toyota-land-cruiser-j200" },
  towBands: [],
};

const VEHICLE = { vehicle_slug: "toyota-land-cruiser", generation_id: "toyota-land-cruiser-j200", label: "تويوتا لاندكروزر 2008-2021" };

/** أول يوم يُحجز: من الغد، بلا جمعة */
function bookableDay(): string {
  let day = addCalendarDays(riyadhDate(Date.now()), 1);
  while (weekdayOf(day) === 5) day = addCalendarDays(day, 1);
  return day;
}

describe("مسارات الطلب على submit_order", () => {
  let db: LocalDb;
  const phone = LOCAL_TEST_PHONES[7];
  const customer: Actor = { role: "authenticated", sub: localTestUserId(phone)!, phone: authPhone(phone) };
  const exec = () => createLocalExecutor(customer, { db });
  let n = 0;

  async function submit(input: Omit<SubmitRequestInput, "idempotency_key">, key = `flow-${Date.now()}-${n++}`) {
    const parsed = submitRequestSchema.parse({ ...input, idempotency_key: key });
    const built = buildSubmitPayload(parsed, CATALOG);
    if (!built.ok) throw new Error(built.error);
    return exec().rpc("submit_order", { payload: built.payload });
  }

  async function itemsOf(requestId: string) {
    return exec().select("request_items", { filters: [eq("request_id", requestId)], order: [{ column: "sort" }] });
  }

  beforeAll(async () => {
    db = await bootLocalDb();
    await exec().rpc("ensure_customer", { p_name: "عميل المسارات" });
  }, 120_000);

  afterAll(async () => {
    await db?.close();
  });

  it("الحجز بخدمتين و«أخرى»: شغل اليد من جدول الأسعار، والخدمات بترتيبها، والموافقة بنصها", async () => {
    const day = bookableDay();
    const request = await submit({
      kind: "booking",
      services: ["alignment", "battery", "other"],
      problem: "صوت طقطقة من قدام مع المطبات",
      slot_date: day,
      slot_time: "09:00",
      vehicle: VEHICLE,
      notes: "تسحب يمين",
    });
    expect(request).toMatchObject({
      kind: "booking",
      stage: "requested",
      payment_status: "unpaid",
      service_key: "alignment",
      service_label: "ميزان أذرعة بالكمبيوتر و2 غيرها",
      problem_text: "صوت طقطقة من قدام مع المطبات",
      slot_date: day,
      slot_time: "09:00",
      notes: "تسحب يمين",
      vehicle_generation_id: "toyota-land-cruiser-j200",
    });
    expect(request.code).toMatch(/^TD-\d{5,}$/);
    const items = await itemsOf(request.id);
    expect(items.map((i) => [i.item_type, i.item_ref, i.unit_price])).toEqual([
      ["labor", "alignment", 15000],
      ["labor", "battery", null],
      ["labor", "other", null],
    ]);
    const services = await exec().select("request_services", { filters: [eq("request_id", request.id)], order: [{ column: "sort" }] });
    expect(services.map((s) => [s.service_slug, s.label])).toEqual([
      ["alignment", "ميزان أذرعة بالكمبيوتر"],
      ["battery", "بطارية"],
      [null, "أخرى"],
    ]);
    const me = await exec().selectOne("customers", { filters: [eq("id", (customer as { sub: string }).sub)] });
    expect(me?.order_messages_consent_text).toBe(ORDER_MESSAGES_CONSENT_TEXT);
    expect(me?.order_messages_consent_at).toBeTruthy();
  });

  it("ضغطتان بنفس المعرّف تُنشئان طلباً واحداً", async () => {
    const key = `double-${Date.now()}`;
    const input = { kind: "booking" as const, services: ["battery"], slot_date: bookableDay(), slot_time: "16:00", vehicle: VEHICLE };
    const [a, b] = await Promise.all([submit(input, key), submit(input, key)]);
    expect(a.id).toBe(b.id);
    const again = await submit(input, key);
    expect(again.id).toBe(a.id);
    expect(await exec().count("requests", [eq("idempotency_key", key)])).toBe(1);
  });

  it("التصفية والمفاتيح: السعر من جدول القائد لكل جودة وطقم، والطقم غير المحدد بلا سعر", async () => {
    const tasfiya = await submit({ kind: "tasfiya", offer: "landcruiser-2008-2015", grade: "agency", slot_date: bookableDay(), slot_time: "16:30", vehicle: VEHICLE });
    expect(tasfiya).toMatchObject({ kind: "tasfiya", service_label: "تصفية كهرباء لاندكروزر 2008-2015", details: [{ label: "الجودة", value: "وكالة" }] });
    expect((await itemsOf(tasfiya.id)).map((i) => [i.item_type, i.grade, i.unit_price])).toEqual([["tasfiya", "agency", 180000]]);

    const keys = await submit({ kind: "keys", key_set: "toyota-land-cruiser-j200-smart", vehicle: { ...VEHICLE, generation_id: null } });
    expect(keys).toMatchObject({ kind: "keys", service_label: "طقم مفاتيح بصمة", vehicle_generation_id: "toyota-land-cruiser-j200", slot_date: null });
    expect((await itemsOf(keys.id)).map((i) => [i.item_ref, i.unit_price, i.warranty_months])).toEqual([["toyota-land-cruiser-j200-smart", 95000, 12]]);

    const unsure = await submit({ kind: "keys", key_set: null, unknown: "unsure", vehicle: { label: "بيجو 3008 2021" } });
    expect(unsure).toMatchObject({ service_key: "key-set-unknown", service_label: "طقم مفاتيح", vehicle_label: "بيجو 3008 2021" });
    expect((await itemsOf(unsure.id)).map((i) => [i.item_ref, i.label, i.unit_price])).toEqual([[null, "طقم مفاتيح", null]]);
  });

  it("السطحة بلا شرائح: بند بلا سعر يُسعَّر لهذا الطلب، والتفاصيل كما كتبها العميل", async () => {
    const tow = await submit({ kind: "tow", reason: "ما تشتغل", location: "حي النقرة", map_link: "https://maps.google.com/?q=27.5,41.7", vehicle: VEHICLE });
    expect(tow).toMatchObject({
      kind: "tow",
      service_key: "tow",
      service_label: "طلب سطحة",
      details: [
        { label: "المشكلة", value: "ما تشتغل" },
        { label: "الموقع", value: "حي النقرة" },
        { label: "الموقع على الخريطة", value: "https://maps.google.com/?q=27.5,41.7" },
      ],
    });
    expect((await itemsOf(tow.id)).map((i) => [i.item_type, i.item_ref, i.unit_price])).toEqual([["tow", null, null]]);
  });

  it("الموعد في يوم مغلق أو بلا سيارة كراجي مسجلة: الرفض من القاعدة، والمعرّف المجهول يُترك", async () => {
    let friday = addCalendarDays(riyadhDate(Date.now()), 1);
    while (weekdayOf(friday) !== 5) friday = addCalendarDays(friday, 1);
    await expect(submit({ kind: "booking", services: ["battery"], slot_date: friday, slot_time: "09:00", vehicle: VEHICLE })).rejects.toMatchObject({ message: "invalid_slot" });
    // سيارة كراجي لم تُرفع للحساب: الطلب يمر بلا ربطها
    const unlinked = await submit({
      kind: "booking",
      services: ["battery"],
      slot_date: bookableDay(),
      slot_time: "09:30",
      vehicle: { ...VEHICLE, vehicle_id: "3f1c2a9e-1b2c-4d5e-8f90-1234567890ab" },
    });
    expect(unlinked.vehicle_id).toBeNull();
  });
});
