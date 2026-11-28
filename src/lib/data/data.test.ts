import { describe, expect, it } from "vitest";
import { BOOKING_RULES } from "@/data/booking";
import { FAQ } from "@/data/faq";
import { GRADES } from "@/data/grades";
import { KEY_PACKAGE } from "@/data/keys";
import { PART_CATEGORIES, PART_TYPES } from "@/data/part-categories";
import { SITE } from "@/data/site";
import { TASFIYA_OFFERS } from "@/data/tasfiya-offers";
import { BODY_TYPES, VEHICLES } from "@/data/vehicles";
import { WARRANTY_RULES } from "@/data/warranty-rules";
import {
  READERS,
  TAGS,
  fillTemplate,
  getKeyPackage,
  getTasfiyaOffer,
  listEnabledVehicles,
  listFaq,
  listMessageTemplates,
  listServices,
  listTasfiyaOffers,
  warrantyLabel,
  warrantyMonthsFor,
} from "./index";

describe("src/data — شكل الجداول", () => {
  it("السيارات: ٧٠ موديل، ٢٠ مفعّلة كلها أولوية A، وكل هيكل من المفاتيح العشرة", () => {
    expect(VEHICLES).toHaveLength(70);
    const enabled = VEHICLES.filter((v) => v.enabled);
    expect(enabled).toHaveLength(20);
    expect(enabled.every((v) => v.priority === "A")).toBe(true);
    const bodies = new Set<string>(BODY_TYPES.map((b) => b.key));
    expect(BODY_TYPES).toHaveLength(10);
    expect(VEHICLES.every((v) => bodies.has(v.body))).toBe(true);
    expect(new Set(VEHICLES.map((v) => v.slug)).size).toBe(70);
  });

  it("الأسعار بالهللة: باقة المفاتيح 700 ر.س", () => {
    expect(KEY_PACKAGE.price).toBe(70000);
    expect(Number.isInteger(KEY_PACKAGE.price)).toBe(true);
  });

  it("الجودتان فقط: وكالة ودرجة أولى", () => {
    expect(GRADES.map((g) => g.name)).toEqual(["وكالة", "درجة أولى"]);
  });

  it("الضمان: كل فئة × جودة لها صف، والمدد غير محددة لين يحددها المالك", () => {
    for (const c of PART_CATEGORIES) {
      for (const g of GRADES) {
        expect(WARRANTY_RULES.some((r) => r.category_key === c.key && r.grade_key === g.key)).toBe(true);
        expect(warrantyMonthsFor(WARRANTY_RULES, c.key, g.key)).toBeNull();
      }
    }
    expect(warrantyLabel(null)).toBe("مدة الضمان تتحدد مع تأكيد السعر");
    expect(warrantyLabel(3)).toBe("ضمان ٣ أشهر");
  });

  it("أنواع القطع كلها في فئات الكهرباء والمكيف، ومفاتيحها فريدة", () => {
    const keys = new Set(PART_CATEGORIES.map((c) => c.key));
    expect(PART_TYPES.every((t) => keys.has(t.category_key))).toBe(true);
    expect(new Set(PART_TYPES.map((t) => t.key)).size).toBe(PART_TYPES.length);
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

  it("لا أثر للنطاق القديم في الأسئلة", () => {
    const text = FAQ.map((f) => `${f.q} ${f.a}`).join(" ");
    for (const word of ["ترهيم", "سمكرة", "عفشة", "ميزان", "كفرات", "تجاري", "أصلي"]) expect(text).not.toContain(word);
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
    expect((await getKeyPackage()).name).toBe("مفتاحين مع البرمجة");
    expect(await listEnabledVehicles()).toHaveLength(20);
    expect((await listServices()).map((s) => s.slug)).toContain("electrical-check");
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
