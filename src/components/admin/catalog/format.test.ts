import { describe, expect, it } from "vitest";
import { filterRows, pageRows, type CatalogRow } from "@/lib/db/admin/catalog";
import { resourceByKey } from "@/lib/validation/admin/catalog";
import { changedFields, displayValue, EMPTY_VALUE, versionKind } from "./format";

const types = resourceByKey("types")!;
const rows: CatalogRow[] = [
  { key: "alternator", name: "دينمو", synonyms: ["مولد"], published: true, system: "electrical", category_key: "electrical", scope_note: null },
  { key: "clutch", name: "كلتش", synonyms: [], published: false, system: null, category_key: "gearbox", scope_note: "borderline" },
  { key: "starter", name: "سلف", synonyms: ["مارش"], published: true, system: "electrical", category_key: "electrical", scope_note: null },
];

describe("القائمة: بحث ومرشحات وصفحات", () => {
  it("البحث بالاسم والمرادف والمفتاح بتطبيع عربي", () => {
    expect(filterRows(rows, types, { q: "مولد", filters: {}, page: 1 }).map((r) => r.key)).toEqual(["alternator"]);
    expect(filterRows(rows, types, { q: "STARTER", filters: {}, page: 1 }).map((r) => r.key)).toEqual(["starter"]);
  });

  it("المرشحات: منطقي، واختيار، و«بلا» للفارغ، ومرشح غير مسموح يُتجاهل", () => {
    expect(filterRows(rows, types, { q: "", filters: { published: "false" }, page: 1 }).map((r) => r.key)).toEqual(["clutch"]);
    expect(filterRows(rows, types, { q: "", filters: { system: "none" }, page: 1 }).map((r) => r.key)).toEqual(["clutch"]);
    expect(filterRows(rows, types, { q: "", filters: { category_key: "electrical" }, page: 1 })).toHaveLength(2);
    expect(filterRows(rows, types, { q: "", filters: { name: "كلتش" }, page: 1 })).toHaveLength(3);
  });

  it("الصفحات: تُقصّ الصفحة الأخيرة وتُضبط الصفحة خارج المدى", () => {
    const many = Array.from({ length: 95 }, (_, i) => ({ key: String(i) }));
    expect(pageRows(many, 1).rows).toHaveLength(40);
    expect(pageRows(many, 3)).toMatchObject({ page: 3, pages: 3 });
    expect(pageRows(many, 3).rows).toHaveLength(15);
    expect(pageRows(many, 99).page).toBe(3);
    expect(pageRows([], 1)).toMatchObject({ page: 1, pages: 1, rows: [] });
  });
});

describe("عرض القيم وفروق النسخ", () => {
  it("المنطقي والمصفوفة والاختيار باسمه والفارغ شرطة", () => {
    const field = (k: string) => types.fields.find((f) => f.key === k)!;
    expect(displayValue(field("published"), true, {})).toBe("نعم");
    expect(displayValue(field("synonyms"), ["أ", "ب"], {})).toBe("أ، ب");
    expect(displayValue(field("scope_note"), "borderline", {})).toBe("حدّية: بانتظار قرار المالك");
    expect(displayValue(field("system"), "electrical", { systems: [{ value: "electrical", label: "الكهرباء" }] })).toBe("الكهرباء");
    expect(displayValue(field("glyph"), null, {})).toBe(EMPTY_VALUE);
  });

  it("الفروق للحقول المتغيرة فقط، ونوع النسخة من قبلها وبعدها", () => {
    const changes = changedFields(types, { name: "دينمو", synonyms: ["مولد"], updated_at: "1" }, { name: "دينمو", synonyms: ["مولد", "جديد"], updated_at: "2" }, {});
    expect(changes.map((c) => c.field.key)).toEqual(["synonyms"]);
    expect(changes[0]).toMatchObject({ before: "مولد", after: "مولد، جديد" });
    expect(versionKind(null, {})).toBe("insert");
    expect(versionKind({}, null)).toBe("delete");
    expect(versionKind({}, {})).toBe("update");
  });
});
