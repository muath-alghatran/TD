/**
 * npx tsx scripts/db/build-seed.ts — يكتب supabase/seed.sql من src/data ومن
 * src/lib/db/sql/seed-defaults.ts. شغّله بعد أي تعديل في src/data، واختبار البذرة يكشف القديم.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSeedSql } from "./seed-sql";

const file = fileURLToPath(new URL("../../supabase/seed.sql", import.meta.url));
writeFileSync(file, buildSeedSql());
console.log(`كُتب ${file}`);
