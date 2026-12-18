/**
 * npx tsx scripts/db/build-types.ts — يطبق supabase/migrations على PGlite ثم يكتب قسم الجداول في
 * src/lib/db/types.ts من الأعمدة والقيود. شغّله بعد أي ترحيل جديد.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createTestDb, REPO_ROOT } from "../../src/lib/db/sql/harness";
import { buildTablesSection, replaceTablesSection } from "./types-gen";

async function main() {
  const file = `${REPO_ROOT}src/lib/db/types.ts`;
  const t = await createTestDb({ seed: false });
  try {
    const section = await buildTablesSection(t);
    writeFileSync(file, replaceTablesSection(readFileSync(file, "utf8"), section));
    console.log(`كُتب ${file}`);
  } finally {
    await t.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
