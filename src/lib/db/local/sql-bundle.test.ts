/**
 * src/lib/db/local/sql-bundle.ts مولَّد من الملفات: يفشل هذا الاختبار إن تغيّر ترحيل أو البذرة أو ما يسبق
 * الترحيلات ولم يُشغَّل npx tsx scripts/db/build-sql-bundle.ts.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SQL_BUNDLE_FILE, buildSqlBundle, readSqlBundleSource } from "../../../../scripts/db/build-sql-bundle";
import { SUPABASE_BOOTSTRAP_SQL, migrationFiles } from "../sql/harness";
import { BOOTSTRAP_SQL, MIGRATIONS, SEED_SQL } from "./sql-bundle";

describe("نص الترحيلات والبذرة للقاعدة المحلية", () => {
  it("الملف المولَّد مطابق للملفات (شغّل scripts/db/build-sql-bundle.ts بعد أي ترحيل أو بذرة)", () => {
    expect(readFileSync(SQL_BUNDLE_FILE, "utf8")).toBe(buildSqlBundle());
  });

  it("الثوابت نفسها: ما يسبق الترحيلات، وكل ترحيل بترتيبه، والبذرة", () => {
    const source = readSqlBundleSource();
    expect(BOOTSTRAP_SQL).toBe(SUPABASE_BOOTSTRAP_SQL);
    expect(MIGRATIONS.map((m) => m.name)).toEqual(migrationFiles());
    expect(MIGRATIONS).toEqual(source.migrations);
    expect(SEED_SQL).toBe(source.seed);
    expect(SEED_SQL.length).toBeGreaterThan(1000);
  });
});
