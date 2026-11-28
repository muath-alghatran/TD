import { describe, expect, it } from "vitest";
import { OUT_OF_SCOPE_TERMS, PART_TYPES } from "@/data/part-categories";
import { buildScopeIndex, isOutOfScope, searchInScope } from "./parts-scope";

const index = buildScopeIndex(PART_TYPES);

describe("قطع التخصص — البحث ورسالة خارج النطاق", () => {
  it("يجد قطع الكهرباء والمكيف بأسمائها ومرادفاتها وأخطائها الإملائية", () => {
    expect(searchInScope("دينمو", index, OUT_OF_SCOPE_TERMS).best?.type.key).toBe("alternator");
    expect(searchInScope("مارش", index, OUT_OF_SCOPE_TERMS).best?.type.key).toBe("starter");
    expect(searchInScope("كمبريسر", index, OUT_OF_SCOPE_TERMS).best?.type.key).toBe("ac_compressor");
    expect(searchInScope("بطاريه", index, OUT_OF_SCOPE_TERMS).best?.type.key).toBe("battery");
    expect(searchInScope("الثروتل", index, OUT_OF_SCOPE_TERMS).best?.type.key).toBe("throttle_body");
  });

  it("صدام وبساتم ومقصات ومساعدات وكفر: رسالة خارج النطاق لا نتيجة فاضية", () => {
    for (const q of ["صدام", "بساتم", "مقصات", "مساعدات", "كفر", "الكفرات", "صدام أمامي", "مساعد خلفي"]) {
      const r = searchInScope(q, index, OUT_OF_SCOPE_TERMS);
      expect(r.outOfScope, q).toBe(true);
    }
  });

  it("داخل التخصص يغلب: «حساس مكينة» و«ماكينة قزاز» ليست خارج النطاق", () => {
    expect(searchInScope("حساس مكينة", index, OUT_OF_SCOPE_TERMS).outOfScope).toBe(false);
    expect(searchInScope("ماكينة قزاز", index, OUT_OF_SCOPE_TERMS).outOfScope).toBe(false);
    expect(isOutOfScope("بطارية", OUT_OF_SCOPE_TERMS)).toBe(false);
  });

  it("بحث لا يطابق شيئاً ولا فيه كلمة خارجية: ليس خارج النطاق (يطلع «اسألنا»)", () => {
    const r = searchInScope("زرزر", index, OUT_OF_SCOPE_TERMS);
    expect(r.failed).toBe(true);
    expect(r.outOfScope).toBe(false);
  });
});
