import { describe, expect, it } from "vitest";
import { OUT_OF_SCOPE_TERMS, PART_CATEGORIES } from "@/data/part-categories";
import { PART_SYSTEMS } from "@/data/part-systems";
import { PART_TYPES } from "@/data/part-types";
import { SEARCH_ALIASES } from "@/data/search-aliases";
import { SERVICES } from "@/data/services";
import { getPartsCatalog } from "@/lib/data";
import { searchableArabic } from "./arabic-text";
import { buildPartIndex, rankParts, searchTokens } from "./part-search";
import { PART_TYPES as DICTIONARY } from "./parts-dictionary";
import { buildScopeIndex, destinationTag, matchAliases, searchStore, sectionHref } from "./parts-scope";

/**
 * كلمات السوق العشرون في برومت v2.1 (القسم 7): كل واحدة تنتهي بقطعة منشورة، أو وجهة، أو رسالة
 * خارج النطاق — ولا واحدة بنتيجة فاضية ولا برسالة «ما لقينا».
 */
const catalog = await getPartsCatalog();
const index = buildScopeIndex(catalog.types);
const search = (q: string) => searchStore(q, index, catalog);

/** أين ينتهي البحث: أول ما يُعرض للعميل */
function endsAt(q: string): string {
  const r = search(q);
  if (r.outOfScope) return "خارج النطاق";
  if (r.destinations.length > 0) return `وجهة ${r.destinations[0].href}`;
  if (r.sections.length > 0) return `قسم ${sectionHref(r.sections[0])}`;
  if (r.parts.length > 0) return `قطعة ${r.parts[0].type.key}`;
  return "ما لقينا";
}

/** الكلمة المخفية كما يكتبها العميل — من جدول search_aliases، ولا تُكتب في غيره إلا في قائمة العشرين هنا */
const HIDDEN = SEARCH_ALIASES.filter((a) => a.hidden).map((a) => a.term);

const TWENTY: [word: string, end: string][] = [
  ["عفشة", "قسم /parts?system=chassis"],
  ["العفشه", "قسم /parts?system=chassis"],
  ["سفايف", "قطعة front_pads"],
  ["اذرعة", "قطعة front_arm"],
  ["عكس", "قطعة cv_axle"],
  ["عكوس", "قطعة cv_axle"],
  ["ضفيرة", "وجهة /booking?service=electrical-check"],
  ["ليات", "قطعة ac_hose"],
  ["ماستر", "قطعة brake_misc"],
  ["بخاخات", "قطعة injectors"],
  ["ريموت", "وجهة /keys"],
  ["مفتاح", "وجهة /keys"],
  ["بصمة", "وجهة /keys"],
  ["battery", "قطعة battery"],
  ["وزن اذرعة", "وجهة /booking?service=alignment"],
  ["صليب", "قطعة u_joint"],
  ["دفرنس", "خارج النطاق"],
  ["سلندر", "خارج النطاق"],
  ["رنج", "خارج النطاق"],
  ["كمبيوتر", "وجهة /booking?service=electrical-check"],
];

describe("كلمات السوق العشرون — وجهة كل واحدة", () => {
  it("القائمة عشرون كلمة بلا تكرار", () => {
    expect(TWENTY).toHaveLength(20);
    expect(new Set(TWENTY.map(([w]) => w)).size).toBe(20);
  });

  it.each(TWENTY)("الكلمة %# تنتهي عند: %s ← %s", (word, end) => {
    expect(endsAt(word)).toBe(end);
    const r = search(word);
    expect(r.failed).toBe(false);
    // الوجهة والقسم وخارج النطاق جواب: لا يُسجَّل طلباً غير ملبّى
    expect(r.gap).toBe(false);
  });

  it("القطع: أول نتيجة «أفضل تطابق» بتطابق تام للاسم أو المرادف", () => {
    for (const [word, end] of TWENTY.filter(([, e]) => e.startsWith("قطعة"))) {
      const r = search(word);
      expect(r.hasBest, word).toBe(true);
      expect(r.parts[0].exact, word).toBe(true);
      expect(`قطعة ${r.parts[0].type.key}`).toBe(end);
    }
  });

  it("العائلة بعد أفضل تطابق: السفايف والأذرعة والليات", () => {
    const keys = (q: string) => search(q).parts.map((m) => m.type.key);
    expect(keys("سفايف").slice(0, 2)).toEqual(["front_pads", "rear_pads"]);
    expect(keys("اذرعة")[0]).toBe("front_arm");
    expect(keys("اذرعة").slice(1, 3).sort()).toEqual(["inner_tie_rod", "rear_arm"]);
    expect(keys("ليات")[0]).toBe("ac_hose");
    expect(keys("ليات").slice(1, 3).sort()).toEqual(["air_hose", "radiator_hose"]);
    expect(keys("سفايف خلفية")[0]).toBe("rear_pads");
    expect(keys("ماستر فرامل")[0]).toBe("brake_misc");
    expect(keys("بخاخ")[0]).toBe("injectors");
    expect(keys("صليبة")[0]).toBe("u_joint");
  });

  it("الكتابة بـ«ال» وبالتاء المربوطة أو الهاء وبالهمزة لا تغيّر الوجهة", () => {
    for (const [a, b] of [
      ["اذرعة", "الأذرعه"],
      ["سفايف", "السفايف"],
      ["ضفيرة", "الضفيره"],
      ["بصمة", "البصمه"],
      ["صليب", "الصليبة"],
      ["عكس", "العكس"],
      ["وزن اذرعة", "وزن الأذرعة"],
      ["كمبيوتر", "الكمبيوتر"],
      ["بخاخات", "البخاخات"],
      ["ريموت", "الريموت"],
      ["battery", "Battery"],
    ]) {
      expect(endsAt(b), b).toBe(endsAt(a));
    }
  });

  it("الكلمة داخل جملة: «مفتاح كامري» و«ابي وزن اذرعة» و«ميزان اذرعة» توصل لوجهتها", () => {
    expect(endsAt("مفتاح كامري")).toBe("وجهة /keys");
    expect(endsAt("ريموت كامري 2020")).toBe("وجهة /keys");
    expect(endsAt("ابي وزن اذرعة")).toBe("وجهة /booking?service=alignment");
    expect(endsAt("ميزان اذرعة")).toBe("وجهة /booking?service=alignment");
    expect(endsAt("فحص كمبيوتر")).toBe("وجهة /booking?service=electrical-check");
  });

  it("«كمبيوتر» لا يعرض «كمبروسر مكيف»: مع الوجهة لا تُعرض إلا القطع المطابقة تطابقاً قوياً", () => {
    const r = search("كمبيوتر");
    expect(r.parts).toEqual([]);
    expect(r.destinations).toEqual([{ href: "/booking?service=electrical-check", label: "فحص كهرباء وكمبيوتر", hint: null }]);
    // والكمبروسر نفسه ما تغيّر
    expect(endsAt("كمبروسر")).toBe("قطعة ac_compressor");
    expect(endsAt("كمبريسر")).toBe("قطعة ac_compressor");
  });

  it("«ماستر كلتش» يبقى خارج النطاق (الكلتش حدّي)، و«علبة فرامل» قطعتها", () => {
    expect(endsAt("ماستر كلتش")).toBe("خارج النطاق");
    expect(endsAt("علبة فرامل")).toBe("قطعة brake_misc");
  });

  it("كلمة خارج النطاق تغلب الوجهة، والبحث الفاضي فعلاً يبقى «ما لقينا» ويُسجَّل", () => {
    expect(endsAt("مفتاح كبوت")).toBe("خارج النطاق");
    const r = search("زرزر");
    expect(endsAt("زرزر")).toBe("ما لقينا");
    expect(r.failed).toBe(true);
    expect(r.gap).toBe(true);
    // رموز بلا كلمة: لا نتيجة، ولا تُسجَّل
    expect(search("!!!").gap).toBe(false);
  });

  it("اسم القسم يبقى كما كان: القسم أول النتائج، والقطع القريبة بالتشابه وحده لا تُعرض معه", () => {
    expect(endsAt("عضلات")).toBe("قسم /parts?system=chassis");
    expect(search("عضلات").parts).toEqual([]);
    const steering = search("دركسون");
    expect(steering.sections.map(sectionHref)).toEqual(["/parts?system=chassis&cat=steering"]);
    expect(steering.parts.length).toBeGreaterThan(0);
  });
});

describe("جدول search_aliases", () => {
  it("كل صف يوصل لهدف موجود: نظام، أو فئة منشورة، أو رابط داخل الموقع باسمه", () => {
    const sorts = SEARCH_ALIASES.map((a) => a.sort);
    expect(new Set(sorts).size).toBe(sorts.length);
    for (const a of SEARCH_ALIASES) {
      expect(a.term.trim(), a.term).not.toBe("");
      if (a.target_kind === "system") expect(PART_SYSTEMS.some((s) => s.key === a.target), a.term).toBe(true);
      else if (a.target_kind === "category") expect(PART_CATEGORIES.some((c) => c.key === a.target && c.published), a.term).toBe(true);
      else {
        expect(a.target, a.term).toMatch(/^\/(keys|booking\?service=[a-z-]+)$/);
        expect(a.label, a.term).toBeTruthy();
      }
    }
  });

  it("وجهة الحجز خدمة منشورة، واسم الوجهة اسم الخدمة نفسه", () => {
    const booking = SEARCH_ALIASES.filter((a) => a.target.startsWith("/booking"));
    expect(booking.length).toBeGreaterThan(0);
    for (const a of booking) {
      const slug = new URLSearchParams(a.target.split("?")[1]).get("service");
      const service = SERVICES.find((s) => s.slug === slug && s.published);
      expect(service, a.term).toBeDefined();
      expect(a.label, a.term).toBe(service?.name);
      expect(destinationTag(a.target)).toBe("حجز");
    }
    expect(destinationTag("/keys")).toBe("متجر");
  });

  it("الكلمة المخفية: مرادف بحث فقط — ليست في أي جدول يُعرض (أسماء، مرادفات، أسطر، أسماء وجهات)", () => {
    expect(HIDDEN.length).toBeGreaterThan(0);
    const display = [
      ...PART_TYPES.flatMap((t) => [t.name, ...t.synonyms]),
      ...DICTIONARY.flatMap((t) => [t.name, ...t.synonyms, t.nameEn]),
      ...PART_CATEGORIES.map((c) => c.name),
      ...PART_SYSTEMS.flatMap((s) => Object.values(s).filter((v): v is string => typeof v === "string")),
      ...SERVICES.flatMap((s) => [s.name, s.hint]),
      ...OUT_OF_SCOPE_TERMS,
      // من الجدول نفسه: ما يُعرض (اسم الوجهة وسطرها)، وكلمات الصفوف غير المخفية
      ...SEARCH_ALIASES.flatMap((a) => [a.label ?? "", a.hint ?? "", a.hidden ? "" : a.term]),
    ].map(searchableArabic);
    for (const term of HIDDEN) {
      // بجذرها بعد توحيد الكتابة: يلتقط «ال» والهاء والتاء المربوطة والجمع
      const root = searchableArabic(term).replace(/ه$/, "");
      expect(root.length).toBeGreaterThanOrEqual(3);
      expect(display.filter((text) => text.includes(root)), term).toEqual([]);
    }
  });

  it("الكلمة المخفية: ما يرجعه البحث لها ليس فيه الكلمة، بأي كتابة — ولا تنتهي بـ«ما لقينا» التي تردّد المكتوب", () => {
    for (const term of HIDDEN) {
      const bare = term.replace(/ة$/, "");
      for (const typed of [term, `ال${term}`, `ال${bare}ه`, bare, `ال${bare}`, `${bare}ات`, `${term} امامية`, `قطع ${term}`, `و${term}`, `${term}ة`]) {
        const r = search(typed);
        expect(r.failed, typed).toBe(false);
        expect(r.outOfScope, typed).toBe(false);
        expect(r.sections.map(sectionHref), typed).toEqual(["/parts?system=chassis"]);
        expect(JSON.stringify(r), typed).not.toContain(bare);
        expect(matchAliases(typed, SEARCH_ALIASES).some((a) => a.hidden), typed).toBe(true);
      }
    }
  });

  it("الجدول داخل الكتالوج بترتيبه", () => {
    expect(catalog.searchAliases).toHaveLength(SEARCH_ALIASES.length);
    expect(catalog.searchAliases.map((a) => a.sort)).toEqual([...catalog.searchAliases.map((a) => a.sort)].sort((x, y) => x - y));
  });
});

describe("ترتيب البحث: التطابق التام للاسم أو المرادف يسبق أي تطابق جزئي", () => {
  it("لا كتابة يشترك فيها نوعان منشوران بعد توحيد الكتابة (لو وُجدت تُذكر هنا بمن يسبق)", () => {
    const owners = new Map<string, Set<string>>();
    for (const type of catalog.types) {
      for (const text of [type.name, ...type.synonyms]) {
        const canonical = searchTokens(text).join(" ");
        owners.set(canonical, (owners.get(canonical) ?? new Set()).add(type.key));
      }
    }
    const shared = [...owners].filter(([, keys]) => keys.size > 1).map(([text, keys]) => `${text}: ${[...keys].join("، ")}`);
    expect(shared).toEqual([]);
  });

  it("كل اسم وكل مرادف في الكتالوج المنشور يرجع نوعه أول نتيجة بتطابق تام", () => {
    const wrong: string[] = [];
    let checked = 0;
    for (const type of catalog.types) {
      for (const text of [type.name, ...type.synonyms]) {
        checked++;
        const r = search(text);
        const first = r.parts[0];
        if (r.outOfScope || !first || first.type.key !== type.key || !first.exact) {
          wrong.push(`«${text}» (${type.key}) ← ${r.outOfScope ? "خارج النطاق" : (first?.type.key ?? "لا شيء")}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(checked).toBeGreaterThan(250);
  });

  it("الاسم التام يسبق المرادف التام، والتام يسبق البادئة ولو كانت لقطعة أشيع", () => {
    const type = (key: string, name: string, synonyms: string[], sourceRows: number) => ({
      key,
      name,
      category: "electrical" as const,
      synonyms,
      nameEn: "",
      confidence: "high" as const,
      sourceRows,
    });
    const tiny = buildPartIndex([type("popular", "حساس حرارة", ["حساس"], 900), type("named", "حساس", [], 0), type("prefixed", "حساسات", [], 900)]);
    expect(rankParts("حساس", tiny).map((m) => m.type.key)).toEqual(["named", "popular", "prefixed"]);
  });

  it("بعد التام لا يأتي اسم تام آخر، والبادئة بعده ولو كانت لقطعة أشيع", () => {
    for (const q of ["حساس", "كمبروسر", "بطارية", "عكس", "ماستر"]) {
      const r = search(q);
      expect(r.parts[0].exact, q).toBe(true);
      expect(r.parts.slice(1).every((m) => !(m.exact && m.matchedIsName)), q).toBe(true);
    }
  });
});
