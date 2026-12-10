import { describe, expect, it } from "vitest";
import { canonicalArabicWord, canonicalArabicWords, normalizeArabic, searchableArabic, stripDefiniteArticle, stripFinalHaa } from "./arabic-text";

describe("normalizeArabic", () => {
  it("يوحّد أشكال الألف", () => {
    expect(normalizeArabic("أكورد")).toBe(normalizeArabic("اكورد"));
    expect(normalizeArabic("إلنترا")).toBe(normalizeArabic("النترا"));
  });

  it("يوحّد التاء المربوطة والألف المقصورة والهمزات", () => {
    expect(normalizeArabic("سيارة")).toBe("سياره");
    expect(normalizeArabic("مصطفى")).toBe("مصطفي");
    expect(normalizeArabic("ئ ؤ")).toBe("ي و");
  });

  it("يحذف التشكيل والتطويل", () => {
    expect(normalizeArabic("كَامْرِي")).toBe("كامري");
    expect(normalizeArabic("كـــامري")).toBe("كامري");
  });

  it("يحوّل الأرقام العربية الهندية ويصغّر اللاتيني ويضغط المسافات", () => {
    expect(normalizeArabic("٢٠٢٢")).toBe("2022");
    expect(normalizeArabic("  CR-V   Hybrid ")).toBe("cr-v hybrid");
  });
});

describe("تطبيع البحث: الهمزات، والتاء المربوطة والهاء، و«ال» التعريف", () => {
  it("normalizeArabic نفسها لا تحذف «ال» ولا الهاء ولا الهمزة المفردة — لمن يستعملها غير بحث القطع", () => {
    expect(normalizeArabic("النترا")).toBe("النترا");
    expect(normalizeArabic("المكيف")).toBe("المكيف");
    expect(normalizeArabic("شمعة")).toBe("شمعه");
    expect(normalizeArabic("كهرباء")).toBe("كهرباء");
    expect(normalizeArabic("CR-V")).toBe("cr-v");
  });

  it("searchableArabic: يحذف الرموز والهمزة المفردة ويبقي الحروف والأرقام", () => {
    expect(searchableArabic("كهرباء")).toBe("كهربا");
    expect(searchableArabic("لي هواء")).toBe(searchableArabic("لي هوا"));
    expect(searchableArabic("«قماش» فرامل!")).toBe("قماش فرامل");
    expect(searchableArabic("CR-V ٢٠٢٢")).toBe("cr v 2022");
    expect(searchableArabic("  ")).toBe("");
  });

  it("الهمزات: «أذرعة» = «اذرعة» = «إذرعة»، و«مسؤول» = «مسوول»، و«كهربائي» = «كهربايي»", () => {
    expect(canonicalArabicWords("أذرعة")).toEqual(canonicalArabicWords("اذرعة"));
    expect(canonicalArabicWords("إذرعة")).toEqual(canonicalArabicWords("اذرعه"));
    expect(canonicalArabicWords("مسؤول")).toEqual(["مسوول"]);
    expect(canonicalArabicWords("كهربائي")).toEqual(["كهربايي"]);
    expect(canonicalArabicWords("آلة")).toEqual(["اله"]);
  });

  it("«ال» التعريف: تُحذف من أول الكلمة، وتبقى في الكلمة القصيرة", () => {
    expect(stripDefiniteArticle("المكيف")).toBe("مكيف");
    expect(stripDefiniteArticle("الدركسون")).toBe("دركسون");
    expect(stripDefiniteArticle("مكيف")).toBe("مكيف");
    // أقصر من أربعة حروف: «الي» ليست «ي» معرّفة
    expect(stripDefiniteArticle("الي")).toBe("الي");
    // في وسط الكلمة لا تُمس
    expect(stripDefiniteArticle("بالون")).toBe("بالون");
  });

  it("التاء المربوطة والهاء: «شمعة» = «شمعه» = «شمع»، والكلمة القصيرة تبقى", () => {
    expect(stripFinalHaa(normalizeArabic("شمعة"))).toBe("شمع");
    expect(stripFinalHaa("شمعه")).toBe("شمع");
    expect(stripFinalHaa("ميه")).toBe("ميه");
    expect(canonicalArabicWord(normalizeArabic("بطارية"))).toBe(canonicalArabicWord(normalizeArabic("البطاريه")));
  });

  it("الكلمة بكتاباتها كلها صيغة واحدة: «ال» + ة/ه + همزة + تشكيل", () => {
    const forms = ["أذرعة", "اذرعة", "اذرعه", "الأذرعة", "الاذرعه", "أَذْرِعَة"];
    expect(new Set(forms.map((f) => canonicalArabicWords(f).join(" "))).size).toBe(1);
    expect(canonicalArabicWords("وزن الأذرعة")).toEqual(canonicalArabicWords("وزن اذرعه"));
    expect(canonicalArabicWords("الصليبة")).toEqual(canonicalArabicWords("صليب"));
    expect(canonicalArabicWords("")).toEqual([]);
  });
});
