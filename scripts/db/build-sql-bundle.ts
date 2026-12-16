/**
 * npx tsx scripts/db/build-sql-bundle.ts — يكتب src/lib/db/local/sql-bundle.ts: ما يسبق الترحيلات
 * (SUPABASE_BOOTSTRAP_SQL من src/lib/db/sql/harness.ts)، ثم نص كل ملف في supabase/migrations بترتيب
 * أسمائه، ثم supabase/seed.sql — ثوابت نصية تقرؤها القاعدة المحلية (PGlite) بلا قراءة ملفات وقت
 * التشغيل. شغّله بعد أي ترحيل أو تعديل في البذرة، واختبار src/lib/db/local/sql-bundle.test.ts يكشف
 * الملف القديم.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MIGRATIONS_DIR, REPO_ROOT, SEED_FILE, SUPABASE_BOOTSTRAP_SQL, migrationFiles } from "../../src/lib/db/sql/harness";

export const SQL_BUNDLE_FILE = `${REPO_ROOT}src/lib/db/local/sql-bundle.ts`;

export interface SqlBundleSource {
  bootstrap: string;
  migrations: { name: string; sql: string }[];
  seed: string;
}

/** المصادر كما هي على القرص */
export function readSqlBundleSource(): SqlBundleSource {
  return {
    bootstrap: SUPABASE_BOOTSTRAP_SQL,
    migrations: migrationFiles().map((name) => ({ name, sql: readFileSync(`${MIGRATIONS_DIR}${name}`, "utf8") })),
    seed: existsSync(SEED_FILE) ? readFileSync(SEED_FILE, "utf8") : "",
  };
}

/** نص الملف المولَّد */
export function buildSqlBundle(source: SqlBundleSource = readSqlBundleSource()): string {
  const literal = (text: string) => JSON.stringify(text);
  const migrations = source.migrations.map((m) => `  { name: ${literal(m.name)}, sql: ${literal(m.sql)} },`).join("\n");
  return [
    "/**",
    " * مولَّد بالأمر npx tsx scripts/db/build-sql-bundle.ts — لا تعدّله يدوياً.",
    " * ما يوفره Supabase قبل الترحيلات، ثم supabase/migrations بترتيب أسمائها، ثم supabase/seed.sql: للقاعدة",
    " * المحلية (src/lib/db/local/instance.ts)، واختبار sql-bundle.test.ts يطابقه مع الملفات.",
    " */",
    "",
    `export const BOOTSTRAP_SQL: string = ${literal(source.bootstrap)};`,
    "",
    "export const MIGRATIONS: readonly { name: string; sql: string }[] = [",
    migrations,
    "];",
    "",
    `export const SEED_SQL: string = ${literal(source.seed)};`,
    "",
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(dirname(SQL_BUNDLE_FILE), { recursive: true });
  writeFileSync(SQL_BUNDLE_FILE, buildSqlBundle());
  console.log(`كُتب ${fileURLToPath(pathToFileURL(SQL_BUNDLE_FILE))}`);
}
