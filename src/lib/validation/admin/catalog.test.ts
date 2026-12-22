/**
 * مواصفة موارد الكتالوج: كل حقل قابل للكتابة عمود حقيقي في جدوله، وكل عمود إلزامي بلا قيمة افتراضية في القاعدة
 * له حقل في المواصفة (فلا يفشل الإدراج بعد التحقق)، وأعمدة الأسعار غائبة، وقواعد التحقق والتحويل.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import {
  CATALOG_RESOURCES,
  CATALOG_TABLES,
  parseTags,
  resourceByKey,
  resourceSchema,
  toLatinDigits,
  valuesFromForm,
  writableFields,
} from "./catalog";

interface Column {
  table_name: string;
  column_name: string;
  is_nullable: "YES" | "NO";
  column_default: string | null;
  is_generated: string;
}

let columns: Column[];

beforeAll(async () => {
  const db = await localDb();
  columns = await db.query<Column>(
    `select table_name, column_name, is_nullable, column_default, is_generated
       from information_schema.columns where table_schema = 'public' and table_name = any($1)`,
    [CATALOG_TABLES],
  );
}, 120_000);

afterAll(async () => {
  await resetLocalDb();
});

describe("المواصفة مقابل الجداول", () => {
  for (const resource of CATALOG_RESOURCES) {
    it(`${resource.key}: الحقول أعمدة حقيقية، والإلزامي بلا افتراضي له حقل`, () => {
      const cols = columns.filter((c) => c.table_name === resource.table);
      const names = new Set(cols.map((c) => c.column_name));
      for (const f of resource.fields) expect(names, `${resource.table}.${f.key}`).toContain(f.key);
      expect(names).toContain(resource.pk);
      expect(resource.fields.some((f) => f.key === resource.title)).toBe(true);
      const writable = new Set(writableFields(resource, "create").map((f) => f.key));
      const readonly = new Set(resource.fields.filter((f) => f.readonly).map((f) => f.key));
      for (const c of cols) {
        if (c.is_nullable === "NO" && c.column_default === null && c.column_name !== "updated_at" && !readonly.has(c.column_name)) {
          expect(writable, `${resource.table}.${c.column_name} إلزامي في القاعدة`).toContain(c.column_name);
        }
      }
      // الأسعار للقائد: لا حقل سعر ولا ضمان في الكتالوج
      for (const f of resource.fields) expect(f.key).not.toMatch(/price|cost|warranty/);
      // المفاتيح تُقرأ من حقل بالاسم
      for (const k of [...resource.columns, ...resource.filters, ...resource.search]) {
        expect(resource.fields.some((f) => f.key === k), `${resource.key}.${k}`).toBe(true);
      }
    });
  }

  it("لا تتكرر مفاتيح الموارد ولا جداولها", () => {
    expect(new Set(CATALOG_RESOURCES.map((r) => r.key)).size).toBe(CATALOG_RESOURCES.length);
    expect(new Set(CATALOG_TABLES).size).toBe(CATALOG_TABLES.length);
  });
});

describe("التحقق", () => {
  const types = resourceByKey("types")!;
  const base = {
    key: "test_part",
    name: "قطعة اختبار",
    category_key: "electrical",
    system: "electrical",
    synonyms: ["أ", "أ", "ب"],
    common: false,
    zone_id: "",
    near_zone_id: null,
    glyph: "",
    image_url: "",
    published: false,
    scope_note: null,
    sort: "",
  };

  it("الفارغ النصي القابل للفراغ يصير null، والمرادفات بلا تكرار، والترتيب الفارغ 0", () => {
    const r = resourceSchema(types, "create").safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data).toMatchObject({ zone_id: null, glyph: null, image_url: null, synonyms: ["أ", "ب"], sort: 0 });
    }
  });

  it("المفتاح بحروف لاتينية صغيرة، والاسم إلزامي، والصورة تبدأ بـ / أو https", () => {
    const schema = resourceSchema(types, "create");
    expect(schema.safeParse({ ...base, key: "Bad Key" }).success).toBe(false);
    expect(schema.safeParse({ ...base, name: "  " }).success).toBe(false);
    expect(schema.safeParse({ ...base, image_url: "http://x.com/a.jpg" }).success).toBe(false);
    expect(schema.safeParse({ ...base, image_url: "/images/a.webp" }).success).toBe(true);
  });

  it("في التعديل المفتاح مقفل: لا يدخل المخطط", () => {
    const r = resourceSchema(types, "update").safeParse({ ...base, key: "other" });
    expect(r.success).toBe(true);
    if (r.success) expect("key" in r.data).toBe(false);
  });

  it("القطعة الحدّية لا تُنشر", () => {
    const r = resourceSchema(types, "create").safeParse({ ...base, published: true, scope_note: "borderline" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].path[0]).toBe("published");
  });

  it("وجهة «صفحة» تبدأ بـ /، وسنة النهاية لا تسبق البداية", () => {
    const aliases = resourceByKey("aliases")!;
    const alias = { term: "كلمة", target_kind: "link", target: "keys", label: "", hint: "", hidden: false, sort: 0 };
    expect(resourceSchema(aliases, "create").safeParse(alias).success).toBe(false);
    expect(resourceSchema(aliases, "create").safeParse({ ...alias, target: "/keys" }).success).toBe(true);
    const gens = resourceByKey("generations")!;
    const gen = { id: "a-b", vehicle_slug: "toyota-camry", code: "", label: "جيل", year_from: 2020, year_to: 2018, body: "sedan-mid", verified: false, sort: 1 };
    expect(resourceSchema(gens, "create").safeParse(gen).success).toBe(false);
    expect(resourceSchema(gens, "create").safeParse({ ...gen, year_to: 2024 }).success).toBe(true);
  });

  it("النص البديل لصورة الجيل إلزامي", () => {
    const images = resourceByKey("vehicle-images")!;
    const row = { generation_id: "toyota-camry-xv70", image_url: "/images/a.webp", alt: "", sort: 0 };
    expect(resourceSchema(images, "create").safeParse(row).success).toBe(false);
    expect(resourceSchema(images, "create").safeParse({ ...row, alt: "كامري من الأمام" }).success).toBe(true);
  });
});

describe("تحويل النموذج", () => {
  it("الأرقام العربية لاتينية، والمرادفات من سطور وفواصل، والفارغ الرقمي القابل للفراغ null", () => {
    expect(toLatinDigits("٢٠٢٤ ۱۲")).toBe("2024 12");
    expect(parseTags("دينمو\nمولد، دينمو\n")).toEqual(["دينمو", "مولد"]);
    const gens = resourceByKey("generations")!;
    const values = valuesFromForm(gens, "create", { id: "a", vehicle_slug: "x", code: "", label: "ج", year_from: "٢٠١٨", year_to: "", body: "van", verified: true, sort: "" });
    expect(values).toMatchObject({ year_from: 2018, year_to: null, verified: true, sort: 0 });
  });
});
