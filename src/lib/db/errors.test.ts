import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DbError } from "./exec/types";
import { DB_ERROR_TEXT, GENERIC_ERROR_TEXT, dbErrorText, isDbErrorMessage, toDbError } from "./errors";

/** رسائل raise في الترحيلات (raise exception '<رسالة>') */
function raisedMessages(): string[] {
  const dir = new URL("../../../supabase/migrations/", import.meta.url);
  const files = ["20261216100000_foundation.sql", "20261216100100_content.sql", "20261216100500_shipping.sql", "20261216100600_functions_orders.sql", "20261216100700_functions_shipping_public.sql"];
  const found = new Set<string>();
  for (const file of files) {
    for (const m of readFileSync(new URL(file, dir), "utf8").matchAll(/raise exception '([a-z_]+)'/g)) found.add(m[1]);
  }
  return [...found];
}

describe("خريطة الأخطاء العربية", () => {
  it("كل رسالة في DbErrorMessage لها نص عربي قصير، بأرقام لاتينية وبلا الكلمات الممنوعة", () => {
    for (const [key, text] of Object.entries(DB_ERROR_TEXT)) {
      expect(text.length, key).toBeGreaterThan(3);
      expect(text.length, key).toBeLessThan(90);
      expect(/[\u0660-\u0669]/.test(text), key).toBe(false);
      for (const word of ["مفتاحين", "باقة", "مؤسسة"]) expect(text, key).not.toContain(word);
    }
  });

  it("كل رسالة ترفعها دوال الواجهة في الترحيلات مترجمة (عدا الداخلية)", () => {
    // داخلية: نطاق حد المحاولات وموضوعه وشرط الانتقال المجهول — أخطاء برمجة لا يراها العميل
    const internal = new Set(["unknown_rate_scope", "invalid_subject", "unknown_condition"]);
    const missing = raisedMessages().filter((m) => !internal.has(m) && dbErrorText(new DbError(m)) === GENERIC_ERROR_TEXT);
    expect(missing).toEqual([]);
    // invalid_entry ترفعها log_demand_gap وصارت في DbErrorMessage
    expect(isDbErrorMessage("invalid_entry")).toBe(true);
    expect(dbErrorText(new DbError("invalid_entry", "22023"))).toBe("البيانات غير صحيحة");
  });

  it("toDbError يوحّد خطأ PGlite وPostgREST والشبكة", () => {
    expect(toDbError({ message: "forbidden", code: "42501", detail: "prices" })).toMatchObject({ dbMessage: "forbidden", code: "42501", details: "prices" });
    expect(toDbError({ message: "stage_mismatch", code: "P0001", details: "x", hint: null })).toMatchObject({ dbMessage: "stage_mismatch", details: "x" });
    expect(toDbError(new TypeError("fetch failed"))).toMatchObject({ code: "NETWORK" });
    // postgrest-js يرجع فشل الاتصال كخطأ بـcode فارغ وتفاصيل هي المكدّس (فلا يصل TypeError حقيقي)
    const offline = toDbError({ message: "TypeError: fetch failed", details: "TypeError: fetch failed\n    at fetch", hint: "", code: "" });
    expect(offline).toMatchObject({ code: "NETWORK", details: null });
    expect(dbErrorText(offline)).toBe("تعذّر الاتصال، جرّب مرة ثانية");
    // رمز غائب (لا فارغ) يبقى P0001 كما كان
    expect(toDbError({ message: "boom" })).toMatchObject({ code: "P0001" });
    const same = new DbError("not_found", "PT404");
    expect(toDbError(same)).toBe(same);
    expect(toDbError("oops")).toMatchObject({ dbMessage: "oops" });
  });

  it("النص: رسالة الدالة، ثم الرمز، ثم النص العام", () => {
    expect(dbErrorText(new DbError("delivery_requires_full", "P0001"))).toBe(DB_ERROR_TEXT.delivery_requires_full);
    expect(dbErrorText({ message: "permission denied for table requests", code: "42501" })).toBe(DB_ERROR_TEXT.forbidden);
    expect(dbErrorText({ message: "duplicate key value", code: "23505" })).toBe("القيمة مسجّلة من قبل");
    expect(dbErrorText(new Error("boom"))).toBe(GENERIC_ERROR_TEXT);
  });
});
