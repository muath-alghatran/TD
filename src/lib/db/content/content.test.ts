/**
 * البذرة في الذاكرة (seed.ts) تطابق القاعدة المحلية بعد supabase/seed.sql جدولاً جدولاً، وتقييم المواصفة في
 * الذاكرة (applySpec) يطابق ترجمتها SQL — فالرجوع للبذرة وقت البناء أو عند خطأ Supabase يعطي ما تعطيه
 * القاعدة نفسها.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLocalExecutor } from "../exec/local";
import { eq, inList, type Filter, type OrderBy } from "../exec/types";
import { bootLocalDb, type LocalDb } from "../local/instance";
import { CONTENT_TABLES, CONTENT_TABLE_TAGS, contentTagsFor, isContentTable, type ContentTable } from "./tables";
import { seedRows } from "./seed";
import { applySpec, matchesFilter } from "./spec";

/** أعمدة لا تُقارن: وقت التعديل، والمعرّف المولّد */
const IGNORED: Partial<Record<ContentTable, string[]>> = { prices: ["id"] };

function normalize(table: ContentTable, rows: readonly object[]): Record<string, unknown>[] {
  return rows
    .map((row) => {
      const copy: Record<string, unknown> = { ...row };
      delete copy.updated_at;
      for (const c of IGNORED[table] ?? []) delete copy[c];
      return copy;
    })
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

describe("البذرة في الذاكرة = القاعدة بعد البذرة", () => {
  let db: LocalDb;
  beforeAll(async () => {
    db = await bootLocalDb({ fixtures: false });
  }, 120_000);
  afterAll(async () => {
    await db?.close();
  });

  it.each(CONTENT_TABLES)("%s", async (table) => {
    const rows = await createLocalExecutor({ role: "service_role" }, { db }).select(table);
    expect(normalize(table, seedRows(table))).toEqual(normalize(table, rows));
  });

  it("المواصفة نفسها تعطي النتيجة نفسها في الذاكرة وفي SQL", async () => {
    const exec = createLocalExecutor({ role: "anon" }, { db });
    const specs: { table: ContentTable; filters?: Filter[]; order?: OrderBy<Record<string, unknown>>[]; columns?: string[]; limit?: number; offset?: number }[] = [
      { table: "part_types", columns: ["key", "sort"], filters: [eq("published", true), eq("category_key", "electrical")], order: [{ column: "sort" }] },
      { table: "faq", columns: ["id"], filters: [{ column: "scopes", op: "contains", value: ["support"] }], order: [{ column: "sort" }, { column: "id" }] },
      { table: "vehicles", columns: ["slug"], filters: [inList("brand_en", ["Toyota", "Honda"])], order: [{ column: "sort", ascending: false }], limit: 5, offset: 2 },
      { table: "vehicle_generations", columns: ["id", "year_from"], order: [{ column: "year_from", nullsFirst: true }, { column: "id" }], limit: 8 },
      { table: "vehicle_generations", columns: ["id"], filters: [{ column: "year_to", op: "is", value: null }, { column: "year_from", op: "gte", value: 2020 }], order: [{ column: "id" }] },
      { table: "services", columns: ["slug"], filters: [{ column: "name", op: "like", value: "%كهرباء%" }], order: [{ column: "slug" }] },
      { table: "part_categories", columns: ["key"], filters: [{ column: "system", op: "neq", value: "electrical" }], order: [{ column: "key" }] },
      { table: "settings", columns: ["key"], filters: [eq("is_public", true)], order: [{ column: "key" }] },
    ];
    for (const spec of specs) {
      const { table, ...rest } = spec;
      const sql = await exec.select(table, rest as never);
      expect(applySpec(seedRows(table) as unknown as Record<string, unknown>[], rest), table).toEqual(sql);
    }
  });
});

describe("تقييم المواصفة في الذاكرة", () => {
  const rows = [
    { id: "a", n: 2, tags: ["x", "y"], meta: { a: 1, b: [1, 2] }, note: null as string | null },
    { id: "b", n: null as number | null, tags: [] as string[], meta: { a: 2 }, note: "مرحبا" },
  ];

  it("null لا يطابق المقارنات، وneq يستبعد null كما في SQL", () => {
    expect(rows.filter((r) => matchesFilter(r, { column: "n", op: "neq", value: 5 })).map((r) => r.id)).toEqual(["a"]);
    expect(rows.filter((r) => matchesFilter(r, { column: "n", op: "lt", value: 5 })).map((r) => r.id)).toEqual(["a"]);
    expect(rows.filter((r) => matchesFilter(r, eq("note", null))).map((r) => r.id)).toEqual(["a"]);
  });

  it("contains للمصفوفة والكائن، وlike بـ % و_ و*", () => {
    expect(matchesFilter(rows[0], { column: "tags", op: "contains", value: ["y"] })).toBe(true);
    expect(matchesFilter(rows[0], { column: "meta", op: "contains", value: { b: [2] } })).toBe(true);
    expect(matchesFilter(rows[1], { column: "meta", op: "contains", value: { a: 1 } })).toBe(false);
    expect(matchesFilter(rows[1], { column: "note", op: "like", value: "مر_با" })).toBe(true);
    expect(matchesFilter(rows[1], { column: "note", op: "ilike", value: "*حب*" })).toBe(true);
  });

  it("الترتيب الافتراضي nulls last تصاعدياً وnulls first تنازلياً، والنتيجة نسخ", () => {
    expect(applySpec(rows, { order: [{ column: "n" }] }).map((r) => r.id)).toEqual(["a", "b"]);
    expect(applySpec(rows, { order: [{ column: "n", ascending: false }] }).map((r) => r.id)).toEqual(["b", "a"]);
    const [copy] = applySpec(rows, { filters: [eq("id", "a")] });
    copy.tags.push("z");
    expect(rows[0].tags).toEqual(["x", "y"]);
  });
});

describe("وسوم الجداول", () => {
  it("كل جدول محتوى بوسم معروف، والوسوم بلا تكرار", () => {
    expect(isContentTable("faq")).toBe(true);
    expect(isContentTable("requests")).toBe(false);
    expect(CONTENT_TABLE_TAGS.prices).toEqual(["prices"]);
    expect(contentTagsFor(["site", "booking_rules", "faq"])).toEqual(["content", "settings", "services"]);
  });
});
