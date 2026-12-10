import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { toDocumentView } from "@/lib/certificate-schema";
import { getDocumentContext, type DocumentContext } from "@/lib/data/documents";
import type { GaragedVehicle } from "@/lib/garage";
import {
  buildDocumentRow,
  documentNumber,
  documentPath,
  ensureDocument,
  findDocumentByToken,
  hasDocument,
  kashfiyaParts,
  newDocumentToken,
  readDocuments,
} from "./documents";
import { applyPatch, buildRequest, resetDemo } from "./requests";
import { DEMO_KEYS } from "./storage";
import type { NewRequest, RequestRow } from "./types";

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

let storage: MemoryStorage;
beforeEach(() => {
  storage = new MemoryStorage();
  (globalThis as unknown as { window: unknown }).window = { localStorage: storage, dispatchEvent: () => true };
});
afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

const PHONE = "0551234567";
const NOW = new Date("2026-12-06T09:00:00Z");

function delivered(input: Partial<NewRequest> & Pick<NewRequest, "kind" | "service_key" | "service_label">, id = "req-1"): RequestRow {
  const row = buildRequest(
    {
      customer_name: "سعد",
      customer_phone: PHONE,
      vehicle_id: null,
      vehicle_slug: "hyundai-accent",
      vehicle_label: "هيونداي أكسنت 2017-2023",
      slot_date: null,
      slot_time: null,
      notes: "",
      details: [],
      ...input,
    },
    new Date("2026-12-01T09:00:00Z"),
    id,
  );
  return applyPatch(row, { stage: "delivered" }, "supervisor", NOW);
}

let context: DocumentContext;
beforeEach(async () => {
  context = await getDocumentContext();
});

describe("توليد وثيقة الصيانة للطلب المسلَّم", () => {
  it("حجز ميزان: كشفية الميزان وحدها، بلا قطع ولا بنود ضمان، وعليها «نموذج»", () => {
    const request = delivered({ kind: "booking", service_key: "alignment", service_label: "ميزان أذرعة بالكمبيوتر" });
    const doc = buildDocumentRow(request, context, NOW, { token: "t1" })!;
    expect(doc.sample).toBe(true);
    expect(doc.status).toBe("valid");
    expect(doc.request_id).toBe(request.id);
    expect(doc.number).toBe(`TD-K-${request.code.replace(/\D/g, "")}`);
    expect(doc.number).toMatch(/^TD-K-\d{5}$/);
    expect(doc.issued_at).toBe("2026-12-06");
    expect(doc.services).toEqual(["ميزان أذرعة بالكمبيوتر"]);
    expect(doc.parts).toEqual([]);
    expect(doc.warranty_items).toEqual([]);
    expect(doc.alignment_readings).toHaveLength(4);
    expect(doc.electrical_readings).toEqual([]);
    expect(doc.photos).toEqual([
      { key: "before", label: "قبل", image_url: null },
      { key: "after", label: "بعد", image_url: null },
    ]);
  });

  it("فحص وتبديل عضلات السيارة من تخصص الميزان: كشفية الميزان", () => {
    for (const key of ["suspension-check", "suspension-replace"]) {
      expect(kashfiyaParts({ kind: "booking", service_key: key }, context), key).toEqual({ electrical: false, alignment: true });
    }
  });

  it("حجز كهرباء: قراءات الكهرباء وحدها", () => {
    const doc = buildDocumentRow(delivered({ kind: "booking", service_key: "battery", service_label: "بطارية" }), context, NOW)!;
    expect(doc.electrical_readings.length).toBeGreaterThan(3);
    expect(doc.alignment_readings).toEqual([]);
    expect(doc.parts).toEqual([]);
  });

  it("حجز بأكثر من خدمة: «الخدمات المنفذة» تسرد الكل، والكشفية بجزأيها إذا اجتمع الكهرباء والميزان", () => {
    const request = delivered({
      kind: "booking",
      service_key: "battery",
      service_label: "بطارية و2 غيرها",
      services: [
        { service_slug: "battery", label: "بطارية", sort: 1 },
        { service_slug: "alignment", label: "ميزان أذرعة بالكمبيوتر", sort: 2 },
        { service_slug: null, label: "أخرى", sort: 3 },
      ],
      problem_text: "صوت طقطقة من قدام مع المطبات",
    });
    expect(kashfiyaParts(request, context)).toEqual({ electrical: true, alignment: true });
    const doc = buildDocumentRow(request, context, NOW, { token: "both" })!;
    expect(doc.services).toEqual(["بطارية", "ميزان أذرعة بالكمبيوتر", "خدمة أخرى: صوت طقطقة من قدام مع المطبات"]);
    expect(doc.electrical_readings.length).toBeGreaterThan(3);
    expect(doc.alignment_readings).toHaveLength(4);
    expect(doc.parts).toEqual([]);
    const view = toDocumentView(doc, "2026-12-06", { siteUrl: "https://example.test", pendingLine: context.pendingLine });
    expect(view.services).toEqual(doc.services);
    expect(view.readings.length).toBe(doc.electrical_readings.length);
    expect(view.alignment).toHaveLength(4);
  });

  it("حجز بخدمتين من تخصص واحد: جزء واحد من الكشفية", () => {
    const electrical = delivered({
      kind: "booking",
      service_key: "battery",
      service_label: "بطارية ودينمو وسلف",
      services: [
        { service_slug: "battery", label: "بطارية", sort: 1 },
        { service_slug: "alternator-starter", label: "دينمو وسلف", sort: 2 },
      ],
    });
    expect(kashfiyaParts(electrical, context)).toEqual({ electrical: true, alignment: false });
    const alignment = delivered({
      kind: "booking",
      service_key: "alignment",
      service_label: "ميزان أذرعة بالكمبيوتر وفحص عضلات السيارة",
      services: [
        { service_slug: "alignment", label: "ميزان أذرعة بالكمبيوتر", sort: 1 },
        { service_slug: "suspension-check", label: "فحص عضلات السيارة", sort: 2 },
      ],
    });
    expect(kashfiyaParts(alignment, context)).toEqual({ electrical: false, alignment: true });
    expect(buildDocumentRow(alignment, context, NOW)!.electrical_readings).toEqual([]);
  });

  it("«أخرى» وحدها: بلا كشفية، والمشكلة في «الخدمات المنفذة»", () => {
    const request = delivered({
      kind: "booking",
      service_key: "other",
      service_label: "خدمة أخرى",
      services: [{ service_slug: null, label: "أخرى", sort: 1 }],
      problem_text: "ريحة بنزين داخل السيارة",
    });
    expect(kashfiyaParts(request, context)).toEqual({ electrical: false, alignment: false });
    const doc = buildDocumentRow(request, context, NOW)!;
    expect(doc.services).toEqual(["خدمة أخرى: ريحة بنزين داخل السيارة"]);
    expect(doc.electrical_readings).toEqual([]);
    expect(doc.alignment_readings).toEqual([]);
  });

  it("المفاتيح والتصفية كهرباء، والسطحة بلا كشفية", () => {
    expect(kashfiyaParts({ kind: "keys", service_key: "k" }, context)).toEqual({ electrical: true, alignment: false });
    expect(kashfiyaParts({ kind: "tasfiya", service_key: "t" }, context)).toEqual({ electrical: true, alignment: false });
    expect(kashfiyaParts({ kind: "tow", service_key: "tow" }, context)).toEqual({ electrical: false, alignment: false });
  });

  it("طلب قطعة: القطعة بجودتها المختارة، وبند ضمان واحد يبدأ يوم التسليم بلا مدة مخترعة", () => {
    const request = delivered({
      kind: "part",
      service_key: "alternator",
      service_label: "دينمو",
      details: [
        { label: "الجودة", value: "وكالة" },
        { label: "طريقة الاستلام", value: "تركيب في مركز حائل" },
      ],
    });
    const doc = buildDocumentRow(request, context, NOW)!;
    expect(doc.parts).toEqual([{ name: "دينمو", grade: "وكالة", qty: 1 }]);
    expect(doc.services).toEqual(["تركيب دينمو"]);
    expect(doc.electrical_readings.length).toBeGreaterThan(0);
    expect(doc.warranty_items).toEqual([{ item: "دينمو (وكالة)", months: null, starts_at: "2026-12-06", ends_at: null }]);
  });

  it("قطعة من عضلات السيارة: كشفية الميزان، وقطعة ميكانيكا عامة: بلا كشفية", () => {
    const chassis = Object.entries(context.partTypes).find(([, t]) => t.system === "chassis")![0];
    const mechanics = Object.entries(context.partTypes).find(([, t]) => t.system === "mechanics")![0];
    expect(kashfiyaParts({ kind: "part", service_key: chassis }, context)).toEqual({ electrical: false, alignment: true });
    expect(kashfiyaParts({ kind: "part", service_key: mechanics }, context)).toEqual({ electrical: false, alignment: false });
    const doc = buildDocumentRow(delivered({ kind: "part", service_key: mechanics, service_label: "قطعة" }), context, NOW)!;
    expect(doc.electrical_readings).toEqual([]);
    expect(doc.alignment_readings).toEqual([]);
  });

  it("مدة الضمان من جدول الضمان حين تُحدَّد، ونهايته من بدايته", () => {
    const withRule: DocumentContext = {
      ...context,
      warrantyRules: context.warrantyRules.map((r) => (r.category_key === "electrical" && r.grade_key === "first" ? { ...r, months: 6 } : r)),
    };
    const request = delivered({ kind: "part", service_key: "alternator", service_label: "دينمو", details: [{ label: "الجودة", value: "درجة أولى" }] });
    expect(buildDocumentRow(request, withRule, NOW)!.warranty_items).toEqual([
      { item: "دينمو (درجة أولى)", months: 6, starts_at: "2026-12-06", ends_at: "2027-06-06" },
    ]);
  });

  it("طقم مفاتيح: الطقم بلا درجة جودة، مع قراءات الكهرباء", () => {
    const doc = buildDocumentRow(
      delivered({ kind: "keys", service_key: "toyota-hilux-an110-remote", service_label: "طقم مفاتيح عادي" }),
      context,
      NOW,
    )!;
    expect(doc.parts).toEqual([{ name: "طقم مفاتيح عادي", grade: null, qty: 1 }]);
    expect(doc.warranty_items).toEqual([{ item: "طقم مفاتيح عادي", months: null, starts_at: "2026-12-06", ends_at: null }]);
    expect(doc.electrical_readings.length).toBeGreaterThan(0);
    expect(JSON.stringify(doc)).not.toContain("مفتاحين");
  });

  it("عرض تصفية: قطع العرض بالجودة المختارة، وبند ضمان لكل قطعة", () => {
    const slug = Object.keys(context.offerParts)[0];
    const doc = buildDocumentRow(
      delivered({ kind: "tasfiya", service_key: slug, service_label: "تصفية كهرباء أكورد", details: [{ label: "الجودة", value: "درجة أولى" }] }),
      context,
      NOW,
    )!;
    expect(doc.parts.length).toBe(context.offerParts[slug].length);
    expect(doc.parts.length).toBeGreaterThan(1);
    expect(doc.parts.every((p) => p.grade === "درجة أولى" && p.qty === 1)).toBe(true);
    expect(doc.warranty_items.map((w) => w.item)).toEqual(doc.parts.map((p) => `${p.name} (درجة أولى)`));
    expect(doc.warranty_items.every((w) => w.months === null && w.ends_at === null)).toBe(true);
    expect(doc.electrical_readings.length).toBeGreaterThan(0);
  });

  it("طلب السطحة بلا وثيقة: نقل لا صيانة", () => {
    const tow = delivered({ kind: "tow", service_key: "tow", service_label: "طلب سطحة" });
    expect(buildDocumentRow(tow, context, NOW)).toBeNull();
    expect(hasDocument(tow)).toBe(false);
    expect(ensureDocument(tow, context, NOW)).toBeNull();
    expect(readDocuments()).toEqual([]);
  });

  it("سيارة من القائمة بجيلها: الماركة والموديل والجيل، والسنة غير معروفة", () => {
    const generationId = Object.keys(context.generations).find((id) => id.startsWith("hyundai-accent") && context.generations[id].label)!;
    const doc = buildDocumentRow(
      delivered({ kind: "booking", service_key: "alignment", service_label: "ميزان", vehicle_generation_id: generationId }),
      context,
      NOW,
    )!;
    expect(doc.vehicle).toMatchObject({ make: "هيونداي", model: "أكسنت", year: null, vin: "", label: null });
    expect(doc.vehicle.generation_label).toBe(context.generations[generationId].label);
  });

  it("سيارة من القائمة بسنتها: السنة من اسم السيارة في الطلب", () => {
    const doc = buildDocumentRow(
      delivered({ kind: "booking", service_key: "battery", service_label: "بطارية", vehicle_slug: "toyota-camry", vehicle_label: "تويوتا كامري 2019" }),
      context,
      NOW,
    )!;
    expect(doc.vehicle).toMatchObject({ make: "تويوتا", model: "كامري", year: 2019, generation_label: null });
  });

  it("سيارة مكتوبة كتابة حرة: تُحفظ كما كتبها العميل بلا تخمين", () => {
    const doc = buildDocumentRow(
      delivered({ kind: "booking", service_key: "battery", service_label: "بطارية", vehicle_slug: null, vehicle_label: "بيجو 3008 موديل 2021" }),
      context,
      NOW,
    )!;
    expect(doc.vehicle).toEqual({
      make: "",
      model: "",
      year: null,
      generation_code: "",
      generation_label: null,
      vin: "",
      vin_is_example: false,
      label: "بيجو 3008 موديل 2021",
    });
  });

  it("سيارة كراجي: بياناتها ورقم هيكلها الكامل، والرقم الناقص لا يُكتب", () => {
    const car: GaragedVehicle = {
      id: "car-1",
      make: "تويوتا",
      model: "كامري",
      year: 0,
      trim: "",
      vin: "4T1BF1FK5HU123456",
      generationCode: "XV70",
      generationLabel: "2017-2024",
      slug: "toyota-camry",
      plate: "—",
      savedAt: "2026-11-01T00:00:00Z",
    };
    const request = delivered({ kind: "booking", service_key: "alignment", service_label: "ميزان", vehicle_id: "car-1", vehicle_slug: "toyota-camry", vehicle_label: "تويوتا كامري 2017-2024" });
    const doc = buildDocumentRow(request, context, NOW, { garage: [car] })!;
    expect(doc.vehicle).toEqual({
      make: "تويوتا",
      model: "كامري",
      year: null,
      generation_code: "XV70",
      generation_label: "2017-2024",
      vin: "4T1BF1FK5HU123456",
      vin_is_example: false,
      label: null,
    });
    const partial = buildDocumentRow(request, context, NOW, { garage: [{ ...car, vin: "4T1BF", year: 2020 }] })!;
    expect(partial.vehicle.vin).toBe("");
    expect(partial.vehicle.year).toBe(2020);
  });

  it("رقم الجوال كامل في الصف، ومموّه في العرض العام: آخر 3 أرقام فقط", () => {
    const doc = buildDocumentRow(delivered({ kind: "booking", service_key: "alignment", service_label: "ميزان" }), context, NOW, { token: "tok" })!;
    expect(doc.customer_phone).toBe(PHONE);
    const view = toDocumentView(doc, "2026-12-06", { siteUrl: "https://example.test", pendingLine: context.pendingLine });
    expect(view.phoneMasked).toBe("•••••••567");
    expect(JSON.stringify(view)).not.toContain(PHONE);
    expect(view.verifyUrl).toBe("https://example.test/verify/tok");
    expect(view.warranty).toBeNull();
  });

  it("الرمز عشوائي لا يُخمَّن، والرقم من رمز الطلب", () => {
    const a = newDocumentToken();
    const b = newDocumentToken();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toBe(b);
    expect(documentNumber("TD-24817")).toBe("TD-K-24817");
    expect(documentPath("abc")).toBe("/orders/abc/document");
  });
});

describe("مخزن الوثائق التجريبي", () => {
  it("ensureDocument متساوي الأثر: وثيقة واحدة للطلب مهما تكرر النداء", () => {
    const request = delivered({ kind: "booking", service_key: "alignment", service_label: "ميزان" });
    const first = ensureDocument(request, context, NOW)!;
    const second = ensureDocument(request, context, new Date("2027-01-01T00:00:00Z"))!;
    expect(second).toEqual(first);
    expect(readDocuments()).toHaveLength(1);
    expect(findDocumentByToken(readDocuments(), first.token)?.number).toBe(first.number);
    const other = ensureDocument(delivered({ kind: "booking", service_key: "battery", service_label: "بطارية" }, "req-2"), context, NOW)!;
    expect(other.token).not.toBe(first.token);
    expect(readDocuments()).toHaveLength(2);
  });

  it("لا وثيقة قبل «تم التسليم»", () => {
    const request = buildRequest(
      { kind: "booking", customer_name: "سعد", customer_phone: PHONE, vehicle_id: null, vehicle_slug: null, vehicle_label: "سيارة", service_key: "battery", service_label: "بطارية", slot_date: null, slot_time: null, notes: "", details: [] },
      NOW,
      "req-3",
    );
    expect(hasDocument(request)).toBe(false);
    expect(ensureDocument(request, context, NOW)).toBeNull();
    expect(readDocuments()).toEqual([]);
  });

  it("«تصفير» يمسح الوثائق، والمخزّن التالف يُقرأ فارغاً", async () => {
    ensureDocument(delivered({ kind: "booking", service_key: "alignment", service_label: "ميزان" }), context, NOW);
    expect(readDocuments()).toHaveLength(1);
    await resetDemo();
    expect(storage.getItem(DEMO_KEYS.documents)).toBeNull();
    storage.setItem(DEMO_KEYS.documents, "{not json");
    expect(readDocuments()).toEqual([]);
    storage.setItem(DEMO_KEYS.documents, JSON.stringify({ a: 1 }));
    expect(readDocuments()).toEqual([]);
  });
});
