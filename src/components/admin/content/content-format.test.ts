import { describe, expect, it } from "vitest";
import { clip, isRestorable, versionSummary, versionTitle, type VersionView } from "./content-format";
import { templateVariablesIn, unknownTemplateVariables, saveTemplateSchema, savePolicySchema, reorderFaqSchema, towTextsSchema, createFaqSchema } from "@/lib/validation/admin/content";

const base: VersionView = { id: 1, table: "faq", key: "scope", op: "update", before: { q: "قبل" }, after: { q: "بعد" }, changed: ["q", "a"], actor_id: null, actor_name: null, at: "2026-12-22T00:00:00Z" };

describe("تسميات السجل", () => {
  it("عنوان العنصر وملخص التعديل", () => {
    expect(versionTitle(base)).toBe("بعد");
    const gone: VersionView = { ...base, op: "delete", after: null };
    expect(versionTitle(gone)).toBe("قبل");
    expect(versionTitle({ ...base, table: "site" } as VersionView)).toBe("نصوص السطحة");
    expect(versionSummary(base)).toBe("تعديل: السؤال، الجواب");
    expect(versionSummary({ op: "insert", changed: [] })).toBe("إضافة");
  });
  it("الاسترجاع: إضافة غير الأسئلة لا ترجع", () => {
    expect(isRestorable({ table: "faq", op: "insert" })).toBe(true);
    expect(isRestorable({ table: "policies", op: "insert" })).toBe(false);
    expect(isRestorable({ table: "policies", op: "update" })).toBe(true);
  });
  it("القص يختصر الفراغات", () => {
    expect(clip("أ  ب\nج", 10)).toBe("أ ب ج");
    expect(clip("x".repeat(100), 10)).toHaveLength(10);
  });
});

describe("تحقق المحتوى", () => {
  it("متغيرات القالب: المجهولة تُرفض", () => {
    expect(templateVariablesIn("هلا {name} {name} {date}")).toEqual(["name", "date"]);
    expect(unknownTemplateVariables("{name} {foo}")).toEqual(["foo"]);
    const bad = saveTemplateSchema.safeParse({ key: "approved_cash", name: "اسم القالب", body: "هلا {name} {foo}" });
    expect(bad.success).toBe(false);
    expect(saveTemplateSchema.safeParse({ key: "approved_cash", name: "اسم القالب", body: "هلا {name} موعدك {date}" }).success).toBe(true);
  });
  it("السياسة: النص الفارغ يصير null، والسؤال يلزمه مكان ظهور، والترتيب بلا تكرار", () => {
    expect(savePolicySchema.parse({ slug: "shipping", title: "سياسة الشحن", body: "   " }).body).toBeNull();
    expect(createFaqSchema.safeParse({ scopes: [], q: "سؤال؟", a: "جواب" }).success).toBe(false);
    expect(createFaqSchema.parse({ scopes: ["home", "home"], q: "سؤال؟", a: "جواب" }).scopes).toEqual(["home"]);
    expect(reorderFaqSchema.safeParse({ ids: ["a", "a"] }).success).toBe(false);
    expect(towTextsSchema.safeParse({ tow_policy: "x", tow_scope: "نطاق", tow_excludes: "مستثنى" }).success).toBe(false);
  });
});
