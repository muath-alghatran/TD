import { describe, expect, it } from "vitest";
import { getPartsCatalog } from "@/lib/data";
import { buildScopeIndex, isOutOfScope, searchInScope } from "./parts-scope";

const catalog = await getPartsCatalog();
const index = buildScopeIndex(catalog.types);
const TERMS = catalog.outOfScopeTerms;
const best = (q: string) => searchInScope(q, index, TERMS).best?.type.key;

describe("قطع المتجر — البحث ورسالة خارج النطاق", () => {
  it("يجد قطع الكهرباء والمكيف بأسمائها ومرادفاتها وأخطائها الإملائية", () => {
    expect(best("دينمو")).toBe("alternator");
    expect(best("مارش")).toBe("starter");
    expect(best("كمبريسر")).toBe("ac_compressor");
    expect(best("بطاريه")).toBe("battery");
    expect(best("الثروتل")).toBe("throttle_body");
  });

  it("يجد قطع الأنظمة الجديدة: عضلات السيارة والدركسون والفرامل والتبريد والعادم والأنوار", () => {
    expect(best("مقص أمامي")).toBe("front_arm");
    expect(best("مساعد خلفي")).toBe("rear_shocks");
    expect(best("علبة دركسون")).toBe("steering_rack");
    expect(best("هوب")).toBe("brake_disc");
    expect(best("رديتر")).toBe("radiator");
    expect(best("شكمان")).toBe("exhaust");
    expect(best("شمعة أمامية")).toBe("headlamp");
    expect(best("اسطب")).toBe("tail_lamp");
    expect(best("كرسي مكينة")).toBe("engine_mount");
    expect(best("كرسي قير")).toBe("trans_mount");
  });

  it("داخل المكينة والقير والبدي والترصيص: رسالة خارج النطاق لا نتيجة فاضية", () => {
    for (const q of ["بساتم", "وجه راس", "شنابر", "طرمبة زيت", "مكينة كاملة", "فلتر قير", "قير كامل", "صدام", "صدام أمامي", "رفرف", "كبوت", "باب", "ترصيص", "سمكرة"]) {
      expect(searchInScope(q, index, TERMS).outOfScope, q).toBe(true);
    }
  });

  it("القطع الحدّية خارج النطاق حتى يقررها المالك: الكلتش، جنزير وسير التيمن، المرايات والزجاج، الكفرات والجنوط", () => {
    for (const q of ["كلتش", "فحمة كلتش", "جنزير تيمن", "سير تيمن", "مراية", "زجاج أمامي", "كفرات", "كفر", "جنوط"]) {
      expect(searchInScope(q, index, TERMS).outOfScope, q).toBe(true);
    }
  });

  it("المنشور يغلب: «حساس مكينة» و«ماكينة قزاز» و«غطاء المكينة» و«زيت قير» ليست خارج النطاق", () => {
    for (const q of ["حساس مكينة", "ماكينة قزاز", "غطاء المكينة", "زيت قير", "زيت مكينة", "شداد"]) {
      expect(searchInScope(q, index, TERMS).outOfScope, q).toBe(false);
    }
    expect(isOutOfScope("بطارية", TERMS)).toBe(false);
  });

  it("بحث لا يطابق شيئاً ولا فيه كلمة خارجية: ليس خارج النطاق (يطلع «اسألنا»)", () => {
    const r = searchInScope("زرزر", index, TERMS);
    expect(r.failed).toBe(true);
    expect(r.outOfScope).toBe(false);
  });
});
