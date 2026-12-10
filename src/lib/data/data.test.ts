import { describe, expect, it } from "vitest";
import { BOOKING_RULES } from "@/data/booking";
import { DASH_LIGHTS } from "@/data/dash-lights";
import { DIAGRAM_ZONE_ROWS } from "@/data/diagram-zones";
import { FAQ } from "@/data/faq";
import { GRADES } from "@/data/grades";
import { KEY_SETS, KEY_SET_ALSO, KEY_SET_FULFILLMENT, KEY_SET_LINE, KEY_SET_NAMES, KEY_SET_UNKNOWN } from "@/data/key-sets";
import { MAINTENANCE_DOCUMENTS } from "@/data/maintenance-documents";
import { PART_CATEGORIES } from "@/data/part-categories";
import { PART_OFFERS } from "@/data/part-offers";
import { PART_SYSTEMS } from "@/data/part-systems";
import { BORDERLINE_PART_KEYS, PART_TYPES } from "@/data/part-types";
import { SEARCH_ALIASES } from "@/data/search-aliases";
import { SERVICES } from "@/data/services";
import { SITE } from "@/data/site";
import { SYMPTOMS } from "@/data/symptoms";
import { TASFIYA_OFFERS } from "@/data/tasfiya-offers";
import { VEHICLE_GENERATIONS } from "@/data/vehicle-generations";
import { VEHICLE_IMAGES } from "@/data/vehicle-images";
import { BODY_TYPES, VEHICLES } from "@/data/vehicles";
import { WARRANTY_RULES } from "@/data/warranty-rules";
import { PART_TYPES as DICTIONARY } from "@/lib/parts-dictionary";
import {
  READERS,
  TAGS,
  availabilityLine,
  documentView,
  fillTemplate,
  generationsForYear,
  generationsOf,
  getPartsCatalog,
  getTasfiyaOffer,
  groupServices,
  groupSymptoms,
  keySetsOf,
  listEnabledVehicles,
  listFaq,
  listKeySets,
  listMessageTemplates,
  listServices,
  listTasfiyaOffers,
  symptomBookingHref,
  towScopeLine,
  warrantyLabel,
  warrantyMonthsFor,
} from "./index";

describe("src/data — شكل الجداول", () => {
  it("السيارات: 70 موديل، 20 مفعّلة كلها أولوية A، وكل هيكل من المفاتيح العشرة", () => {
    expect(VEHICLES).toHaveLength(70);
    const enabled = VEHICLES.filter((v) => v.enabled);
    expect(enabled).toHaveLength(20);
    expect(enabled.every((v) => v.priority === "A")).toBe(true);
    const bodies = new Set<string>(BODY_TYPES.map((b) => b.key));
    expect(BODY_TYPES).toHaveLength(10);
    expect(VEHICLES.every((v) => bodies.has(v.body))).toBe(true);
    expect(new Set(VEHICLES.map((v) => v.slug)).size).toBe(70);
  });

  it("المنشأة: الاسم التجاري والرقم الموحد والموقع فقط، بلا نوع المنشأة، وسياسة السطحة بنصها الموحد", () => {
    expect(Object.keys(SITE)).not.toContain("entity_type");
    expect(JSON.stringify(SITE)).not.toContain("مؤسسة");
    expect(SITE.tow_policy).toBe("نصف قيمة السطحة علينا بعد قبولك عرض السعر، والنصف الثاني يُضاف لفاتورتك");
    expect(SITE.unified_number).toBe("7050743280");
  });

  it("نطاق السطحة يذكر التخصصين وما لا تشمله، ويُقرأ من جدول site في الأسئلة (v2.1)", async () => {
    expect(SITE.tow_scope).toContain("الكهرباء");
    expect(SITE.tow_scope).toContain("عضلات السيارة");
    expect(SITE.tow_scope).toContain("الدركسون");
    expect(towScopeLine(SITE)).toBe(`${SITE.tow_scope}، ${SITE.tow_excludes}`);
    const tow = (await listFaq("support")).find((f) => f.id === "tow");
    expect(tow?.a).toContain(`السطحة ${towScopeLine(SITE)}.`);
    expect(tow?.a).toContain(SITE.tow_policy);
    expect(tow?.a).not.toMatch(/\{\w+\}/);
  });

  it("الخدمات: ثلاث للميزان ثم سبع للكهرباء، وكلها بتخصص", () => {
    const alignment = SERVICES.filter((s) => s.specialty === "alignment");
    const electrical = SERVICES.filter((s) => s.specialty === "electrical");
    expect(alignment.map((s) => s.name)).toEqual(["ميزان أذرعة بالكمبيوتر", "فحص عضلات السيارة", "تبديل عضلات السيارة"]);
    expect(electrical).toHaveLength(7);
    expect(new Set(SERVICES.map((s) => s.slug)).size).toBe(SERVICES.length);
    const groups = groupServices(SERVICES);
    expect(groups.map((g) => g.name)).toEqual(["الميزان", "الكهرباء"]);
    expect(groups[0].services).toHaveLength(3);
  });

  it("الأجيال: كل موديل مفعّل له جيل واحد على الأقل، وكلها مسودة بهيكل موديلها", () => {
    const enabled = VEHICLES.filter((v) => v.enabled);
    for (const v of enabled) {
      const rows = generationsOf(VEHICLE_GENERATIONS, v.slug);
      expect(rows.length, v.slug).toBeGreaterThan(0);
      expect(rows.every((g) => g.body === v.body), v.slug).toBe(true);
    }
    expect(VEHICLE_GENERATIONS.every((g) => g.verified === false)).toBe(true);
    expect(new Set(VEHICLE_GENERATIONS.map((g) => g.id)).size).toBe(VEHICLE_GENERATIONS.length);
    const slugs = new Set(enabled.map((v) => v.slug));
    expect(VEHICLE_GENERATIONS.every((g) => slugs.has(g.vehicle_slug))).toBe(true);
    expect(VEHICLE_GENERATIONS.every((g) => g.year_from === null || g.year_to === null || g.year_from < g.year_to)).toBe(true);
  });

  it("الأجيال حسب السنة: جيل واحد عادةً، وجيلان في سنة التحول، وأقدم جيل يغطي ما قبله", () => {
    expect(generationsForYear(VEHICLE_GENERATIONS, "toyota-camry", 2020).map((g) => g.code)).toEqual(["XV70"]);
    expect(generationsForYear(VEHICLE_GENERATIONS, "toyota-camry", 2017).map((g) => g.code)).toEqual(["XV50", "XV70"]);
    expect(generationsForYear(VEHICLE_GENERATIONS, "toyota-camry", 2003).map((g) => g.code)).toEqual(["XV40"]);
    expect(generationsForYear(VEHICLE_GENERATIONS, "toyota-camry", 2027).map((g) => g.code)).toEqual(["XV80"]);
    expect(generationsForYear(VEHICLE_GENERATIONS, "ford-taurus", 2005)).toEqual([]);
    expect(generationsOf(VEHICLE_GENERATIONS, "lexus-lx")).toEqual([]);
  });

  it("صور الأجيال فارغة حتى تُرفع من لوحة التحكم", () => {
    expect(VEHICLE_IMAGES).toEqual([]);
  });

  it("الجودتان فقط: وكالة ودرجة أولى", () => {
    expect(GRADES.map((g) => g.name)).toEqual(["وكالة", "درجة أولى"]);
  });

  it("الأنظمة الأربعة، وفئات القاموس موزعة عليها كما في البرومت", () => {
    expect(PART_SYSTEMS.map((s) => s.name)).toEqual(["الكهرباء", "التكييف", "الميزان وعضلات السيارة", "الميكانيكا العامة"]);
    const systemOf = (key: string) => PART_CATEGORIES.find((c) => c.key === key)?.system;
    expect(systemOf("electrical")).toBe("electrical");
    expect(systemOf("lights")).toBe("electrical");
    expect(systemOf("ac")).toBe("ac");
    expect(systemOf("suspension")).toBe("chassis");
    expect(systemOf("steering")).toBe("chassis");
    for (const key of ["cooling", "brakes", "engine", "fuel", "filters"]) expect(systemOf(key), key).toBe("mechanics");
    expect(PART_CATEGORIES.find((c) => c.key === "suspension")?.name).toBe("عضلات السيارة");
    for (const key of ["body", "mirrors", "wheels", "transmission"]) expect(PART_CATEGORIES.find((c) => c.key === key)?.published, key).toBe(false);
  });

  it("أنواع القطع: كل القاموس ومعه أنواع الموقع السبعة، بمفاتيح فريدة وأعمدة لوحة التحكم", () => {
    expect(PART_TYPES).toHaveLength(DICTIONARY.length + 7);
    expect(new Set(PART_TYPES.map((t) => t.key)).size).toBe(PART_TYPES.length);
    const categories = new Set<string>(PART_CATEGORIES.map((c) => c.key));
    expect(PART_TYPES.every((t) => categories.has(t.category_key))).toBe(true);
    expect(PART_TYPES.every((t) => t.image_url === null)).toBe(true);
    // المنشور له نظام وفئة منشورة، وغير المنشور له سبب وبلا نظام
    const published = new Set<string>(PART_CATEGORIES.filter((c) => c.published).map((c) => c.key));
    for (const t of PART_TYPES) {
      if (t.published) {
        expect(t.system, t.key).not.toBeNull();
        expect(t.scope_note, t.key).toBeNull();
        expect(published.has(t.category_key), t.key).toBe(true);
        expect(t.system, t.key).toBe(PART_CATEGORIES.find((c) => c.key === t.category_key)?.system);
      } else {
        expect(t.system, t.key).toBeNull();
        expect(t.scope_note, t.key).not.toBeNull();
        expect(t.zone_id, t.key).toBeNull();
        expect(t.common, t.key).toBe(false);
      }
    }
    expect(PART_TYPES.filter((t) => t.published)).toHaveLength(83);
  });

  it("قاعدة النطاق: خارجه داخل المكينة وداخل القير والبدي، وداخله الكراسي والسيور والتبريد والفرامل والوقود والعادم", () => {
    const row = (key: string) => PART_TYPES.find((t) => t.key === key)!;
    for (const key of ["pistons", "rings", "head_gasket", "main_bearings", "oil_pump", "engine_assembly"]) expect(row(key).scope_note, key).toBe("inside_engine");
    for (const key of ["trans_filter", "trans_pan", "gearbox_assembly"]) expect(row(key).scope_note, key).toBe("inside_gearbox");
    for (const key of ["front_bumper", "fender", "hood", "door", "grille"]) expect(row(key).scope_note, key).toBe("body");
    for (const key of ["engine_mount", "trans_mount", "drive_belt", "belt_tensioner", "radiator", "water_pump", "front_pads", "brake_disc", "fuel_pump", "exhaust", "catalytic"]) {
      expect(row(key).published, key).toBe(true);
      expect(row(key).system, key).toBe("mechanics");
    }
    // الشمعات والاسطبات تُحسب كهرباء (القرار 4)
    for (const key of ["headlamp", "tail_lamp", "fog_lamp"]) expect(row(key).system, key).toBe("electrical");
    for (const key of ["front_shocks", "front_arm", "ball_joint", "steering_rack", "wheel_bearing"]) expect(row(key).system, key).toBe("chassis");
    expect(row("cabin_filter").system).toBe("ac");
    expect(row("window_regulator").published).toBe(true);
  });

  it("القطع الحدّية العشر غير منشورة حتى يقررها المالك", () => {
    expect(BORDERLINE_PART_KEYS).toHaveLength(10);
    for (const key of BORDERLINE_PART_KEYS) {
      const row = PART_TYPES.find((t) => t.key === key);
      expect(row?.published, key).toBe(false);
      expect(row?.scope_note, key).toBe("borderline");
    }
  });

  it("نقاط المخطط: 42 قطعة لها موضع وشكل، والباقي بلا نقطة", () => {
    const placed = PART_TYPES.filter((t) => t.zone_id !== null);
    expect(placed).toHaveLength(42);
    expect(placed.every((t) => t.glyph === t.key && t.published)).toBe(true);
    expect(PART_TYPES.filter((t) => t.zone_id === null).every((t) => t.glyph === null)).toBe(true);
    expect(new Set(placed.map((t) => t.zone_id)).size).toBe(10);
  });

  it("أقرب نقطة: لقطع منشورة بلا موضع مرسوم فقط، ولا تجتمع مع نقطة القطعة", () => {
    const near = PART_TYPES.filter((t) => t.near_zone_id !== null);
    expect(near).toHaveLength(16);
    expect(near.every((t) => t.published && t.zone_id === null && t.glyph === null)).toBe(true);
    const zones = new Set(DIAGRAM_ZONE_ROWS.map((z) => z.id));
    expect(near.every((t) => t.near_zone_id !== null && zones.has(t.near_zone_id))).toBe(true);
    // المنطقة من نظام القطعة نفسه: لا قطعة كهرباء تضيء منطقة ميكانيكا
    const layerOf = new Map(DIAGRAM_ZONE_ROWS.map((z) => [z.id, z.layer]));
    for (const t of near) expect(layerOf.get(t.near_zone_id!), t.key).toBe(t.system);
  });

  it("عروض القطع: كل قطعة منشورة بالجودتين، والسعر والضمان فارغان", () => {
    expect(PART_OFFERS).toHaveLength(83 * 2);
    expect(PART_OFFERS.every((o) => o.price === null && o.warranty_months === null)).toBe(true);
    expect(availabilityLine(PART_OFFERS[0])).toBe("متوفرة بالطلب");
    expect(availabilityLine(null)).toBe("التوفر بعد التأكيد");
  });

  it("الضمان: كل فئة منشورة × جودة لها صف، والمدد غير محددة لين يحددها المالك", () => {
    for (const c of PART_CATEGORIES.filter((x) => x.published)) {
      for (const g of GRADES) {
        expect(WARRANTY_RULES.some((r) => r.category_key === c.key && r.grade_key === g.key), c.key).toBe(true);
        expect(warrantyMonthsFor(WARRANTY_RULES, c.key, g.key)).toBeNull();
      }
    }
    expect(WARRANTY_RULES).toHaveLength(PART_CATEGORIES.filter((x) => x.published).length * GRADES.length);
    expect(warrantyLabel(null)).toBe("مدة الضمان تتحدد مع تأكيد السعر");
    expect(warrantyLabel(3)).toBe("ضمان 3 أشهر");
  });

  it("أطقم المفاتيح: لكل جيل طقمان (بصمة وعادي)، بلا صور ولا أسعار ولا مدد", () => {
    expect(KEY_SETS).toHaveLength(VEHICLE_GENERATIONS.length * 2);
    for (const g of VEHICLE_GENERATIONS) {
      expect(keySetsOf(KEY_SETS, g.id).map((k) => k.name), g.id).toEqual(["طقم مفاتيح بصمة", "طقم مفاتيح عادي"]);
    }
    expect(KEY_SETS.every((k) => k.image_url === null && k.price === null && k.warranty_months === null && k.published)).toBe(true);
    expect(KEY_SET_LINE).toBe("مفتاحان مع البرمجة");
    expect(keySetsOf(KEY_SETS, null)).toEqual([]);
  });

  it("متجر المفاتيح: الاستلام واحد، والجيل بلا أطقم بطاقة واحدة، ومعها «ما أعرف، حددوه لي»", () => {
    expect(KEY_SET_FULFILLMENT).toBe("برمجة في المركز");
    expect(KEY_SET_UNKNOWN.title).toBe("نحدد طقم سيارتك ونأكده لك");
    expect(KEY_SET_UNKNOWN.option).toBe("ما أعرف، حددوه لي");
    expect(KEY_SET_UNKNOWN.label).toBe("طقم مفاتيح");
    expect(Object.values(KEY_SET_NAMES).every((n) => n.startsWith("طقم مفاتيح"))).toBe(true);
    expect(KEY_SET_ALSO).toEqual({ smart: "مفتاح ذكي", remote: "مفتاح بريموت" });
    // معرّف الطقم يبدأ بمعرّف جيله: منه يُعرف الجيل في الطلب
    expect(KEY_SETS.every((k) => k.id === `${k.generation_id}-${k.key_type}`)).toBe(true);
  });

  it("الأعراض: 12 عرَضاً (6 للميزان وعضلات السيارة و6 للكهرباء)، احتمال لا تشخيص، وخدمتها موجودة", () => {
    expect(SYMPTOMS).toHaveLength(12);
    const groups = groupSymptoms(SYMPTOMS);
    expect(groups.map((g) => [g.name, g.symptoms.length])).toEqual([
      ["الميزان وعضلات السيارة", 6],
      ["الكهرباء", 6],
    ]);
    const services = new Set(SERVICES.map((s) => s.slug));
    for (const s of SYMPTOMS) {
      expect(services.has(s.service_slug), s.id).toBe(true);
      expect(s.note.startsWith("الأقرب"), s.id).toBe(true);
      expect(s.note.endsWith("ونأكده بالفحص."), s.id).toBe(true);
      expect(SERVICES.find((x) => x.slug === s.service_slug)?.specialty, s.id).toBe(s.specialty);
    }
    expect(symptomBookingHref(SYMPTOMS[0])).toBe(`/booking?service=alignment&note=${encodeURIComponent("السيارة تسحب يمين أو يسار")}`);
  });

  it("لمبات الطبلون: 8، والحمراء الزيت والحرارة والفرامل فقط «وقّف واطلب سطحة»، والصفراء «احجز فحص»", () => {
    expect(DASH_LIGHTS.map((l) => l.name)).toEqual(["البطارية", "المكينة", "الحرارة", "الزيت", "الفرامل", "ABS", "الوسادة الهوائية", "ضغط الكفرات"]);
    expect(DASH_LIGHTS.filter((l) => l.color === "red").map((l) => l.id).sort()).toEqual(["brakes", "oil", "temperature"]);
    for (const l of DASH_LIGHTS) {
      expect(l.action, l.id).toBe(l.color === "red" ? "وقّف واطلب سطحة" : "احجز فحص");
      expect(l.service_slug === null, l.id).toBe(l.color === "red");
    }
  });

  it("وثيقة المثال: رقم الجوال مموّه في العرض العام، والضمان لكل بند بلا مدة مخترعة", () => {
    const row = MAINTENANCE_DOCUMENTS[0];
    expect(row.token).toBe("sample");
    expect(row.sample).toBe(true);
    const view = documentView(row, row.issued_at, "https://example.test");
    expect(view.phoneMasked).toBe("•••••••123");
    expect(JSON.stringify(view)).not.toContain(row.customer_phone);
    expect(view.verifyUrl).toBe("https://example.test/verify/sample");
    expect(view.warrantyItems.every((w) => w.months === null && w.endsAt === null)).toBe(true);
    // بلا مدة محددة لا حالة «ساري»: يُعرض السطر البديل مكانها
    expect(view.warranty).not.toBeNull();
    expect(view.warranty?.status).toBeNull();
    expect(view.alignment).toHaveLength(4);
    expect(view.photos.map((p) => [p.label, p.imageUrl])).toEqual([
      ["قبل", null],
      ["بعد", null],
    ]);
  });

  it("عروض التصفية الأربعة بنفس روابط الباقات السابقة، وكل الأسعار null وكلها منشورة", () => {
    expect(TASFIYA_OFFERS.map((o) => o.slug)).toEqual(["landcruiser-2008-2015", "accord-2013-2017", "lexus-lx-2016-2019", "patrol-2010-2024"]);
    expect(TASFIYA_OFFERS.every((o) => o.prices.agency === null && o.prices.first === null && o.published)).toBe(true);
    const slugs = new Set(VEHICLES.map((v) => v.slug));
    expect(TASFIYA_OFFERS.every((o) => slugs.has(o.vehicle_slug))).toBe(true);
  });

  it("الحجز: الجمعة مغلقة، والمواعيد داخل الفترتين وآخرها 19:30، ويطابق دوام المنشأة", () => {
    expect(BOOKING_RULES.closed_weekdays).toEqual([5]);
    expect(SITE.closed_weekdays).toEqual([5]);
    const all = BOOKING_RULES.periods.flatMap((p) => p.slots);
    expect(all.at(-1)).toBe("19:30");
    for (const period of BOOKING_RULES.periods) {
      const site = SITE.opening_periods.find((p) => p.key === period.key);
      expect(site?.from).toBe(period.from);
      expect(site?.to).toBe(period.to);
      expect(period.slots.every((s) => s >= period.from && s <= period.to)).toBe(true);
    }
  });

  it("لا أثر للكلمات الممنوعة ولا لأرقام مشرقية في نصوص الجداول", () => {
    const text = JSON.stringify([FAQ, SERVICES, SITE, SYMPTOMS, DASH_LIGHTS, PART_SYSTEMS, PART_CATEGORIES, PART_TYPES, KEY_SETS, KEY_SET_NAMES, KEY_SET_ALSO, KEY_SET_UNKNOWN, KEY_SET_FULFILLMENT, VEHICLE_GENERATIONS, MAINTENANCE_DOCUMENTS]);
    // الكلمة التي لا تُكتب في الواجهة تُقرأ من جدول مرادفات البحث (hidden)، ولا تُكتب هنا
    const hiddenTerms = SEARCH_ALIASES.filter((alias) => alias.hidden).map((alias) => alias.term);
    expect(hiddenTerms.length).toBeGreaterThan(0);
    for (const word of ["مؤسسة", ...hiddenTerms, "مجاني", "تجاري", "أصلي", "باقة", "مفتاحين"]) expect(text, word).not.toContain(word);
    expect(/[\u0660-\u0669]/.test(text)).toBe(false);
  });
});

describe("src/lib/data — دوال القراءة", () => {
  it("كل دالة قراءة لها وسم من القائمة", () => {
    const allowed = new Set<string>(Object.values(TAGS));
    expect(READERS.length).toBeGreaterThan(10);
    for (const r of READERS) {
      expect(r.tags.length, r.name).toBeGreaterThan(0);
      expect(r.tags.every((t) => allowed.has(t)), r.name).toBe(true);
    }
  });

  it("تقرأ البيانات بشكلها", async () => {
    expect(await listKeySets()).toHaveLength(KEY_SETS.length);
    const catalog = await getPartsCatalog();
    expect(catalog.systems).toHaveLength(4);
    expect(catalog.types).toHaveLength(83);
    expect(catalog.types.every((t) => t.published)).toBe(true);
    expect(catalog.outOfScopeTerms).toContain("بساتم");
    expect(await listEnabledVehicles()).toHaveLength(20);
    expect((await listServices()).map((s) => s.slug).slice(0, 4)).toEqual(["alignment", "suspension-check", "suspension-replace", "electrical-check"]);
    expect(await listTasfiyaOffers()).toHaveLength(4);
    expect((await getTasfiyaOffer("accord-2013-2017"))?.model_ar).toBe("أكورد");
    expect(await getTasfiyaOffer("nope")).toBeNull();
    expect((await listFaq("keys")).map((f) => f.q)).toEqual(["وش الفرق بين البصمة والعادي؟", "وش يصير بعد ما أرسل الطلب؟"]);
  });

  it("قوالب الرسائل تتعبأ بالمتغيرات، والناقص يبقى ظاهراً", async () => {
    const [tpl] = await listMessageTemplates();
    const text = fillTemplate(tpl.body, { name: "سعد", service: "دينمو", amount: "700", paymentType: "عربون" });
    expect(text).toContain("هلا سعد");
    expect(text).toContain("700 ر.س (عربون)");
    expect(text).toContain("{date}");
  });
});
