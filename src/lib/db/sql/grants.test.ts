import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

/**
 * الصلاحيات صريحة في الترحيلات (القرار 326): مشاريع Supabase الجديدة لا تعرض جداول public الجديدة
 * لواجهة البيانات تلقائياً (منذ 30 مايو 2026)، والقديمة كانت تفتح كل جديد للأدوار الثلاثة. فلا يصح
 * أن تعتمد الترحيلات على أي من الوضعين: كل جدول ودالة وتسلسل يأخذ منحه وسحبه صراحةً، وتخرج مصفوفة
 * الصلاحيات نفسها مهما كان الوضع الافتراضي. الاختبار يبني القاعدة بالأوضاع الثلاثة ويقارن.
 */

const ROLES = ["anon", "authenticated", "service_role"] as const;

interface Matrix {
  tables: string[];
  columns: string[];
  functions: string[];
  sequences: string[];
}

async function matrix(t: TestDb): Promise<Matrix> {
  const tables = await t.query<{ line: string }>(
    `select format('%s %s %s:%s', r.role, c.relname, p.priv, has_table_privilege(r.role, c.oid, p.priv)) as line
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
      cross join unnest($1::text[]) as r(role)
      cross join unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) as p(priv)
      where c.relkind in ('r', 'v', 'm', 'p')
      order by 1`,
    [ROLES],
  );
  // منح الأعمدة (update على أعمدة بعينها) يظهر هنا لا في صلاحية الجدول
  const columns = await t.query<{ line: string }>(
    `select format('%s %s.%s %s:%s', r.role, c.relname, a.attname, p.priv, has_column_privilege(r.role, c.oid, a.attnum, p.priv)) as line
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
       join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      cross join unnest($1::text[]) as r(role)
      cross join unnest(array['select', 'insert', 'update']) as p(priv)
      where c.relkind in ('r', 'v', 'm', 'p')
      order by 1`,
    [ROLES],
  );
  const functions = await t.query<{ line: string }>(
    `select format('%s %s(%s):%s', r.role, p.proname, pg_get_function_identity_arguments(p.oid), has_function_privilege(r.role, p.oid, 'execute')) as line
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
      cross join unnest($1::text[]) as r(role)
      order by 1`,
    [ROLES],
  );
  const sequences = await t.query<{ line: string }>(
    `select format('%s %s %s:%s', r.role, c.relname, p.priv, has_sequence_privilege(r.role, c.oid, p.priv)) as line
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
      cross join unnest($1::text[]) as r(role)
      cross join unnest(array['usage', 'select', 'update']) as p(priv)
      where c.relkind = 'S'
      order by 1`,
    [ROLES],
  );
  return {
    tables: tables.map((r) => r.line),
    columns: columns.map((r) => r.line),
    functions: functions.map((r) => r.line),
    sequences: sequences.map((r) => r.line),
  };
}

/** السطور المختلفة فقط، ليقرأ الفاشل الفرق مباشرة */
function diff(a: string[], b: string[]): { only_first: string[]; only_second: string[] } {
  const inB = new Set(b);
  const inA = new Set(a);
  return { only_first: a.filter((l) => !inB.has(l)), only_second: b.filter((l) => !inA.has(l)) };
}

describe("الصلاحيات صريحة: لا تعتمد على الوضع الافتراضي للمشروع", () => {
  let legacy: Matrix;
  let strict: Matrix;
  let strictNoPublic: Matrix;

  beforeAll(async () => {
    const built = await Promise.all(
      (["legacy", "strict", "strict_no_public"] as const).map(async (defaults) => {
        const t = await createTestDb({ defaults, seed: false });
        try {
          return await matrix(t);
        } finally {
          await t.close();
        }
      }),
    );
    [legacy, strict, strictNoPublic] = built;
  }, 120_000);


  it("الجداول: مصفوفة واحدة في المشروع القديم والجديد", () => {
    expect(legacy.tables.length).toBeGreaterThan(200);
    expect(diff(legacy.tables, strict.tables)).toEqual({ only_first: [], only_second: [] });
    expect(diff(legacy.tables, strictNoPublic.tables)).toEqual({ only_first: [], only_second: [] });
  });

  it("الأعمدة: منح الأعمدة نفسها", () => {
    expect(diff(legacy.columns, strict.columns)).toEqual({ only_first: [], only_second: [] });
    expect(diff(legacy.columns, strictNoPublic.columns)).toEqual({ only_first: [], only_second: [] });
  });

  it("الدوال: التنفيذ نفسه، ولا دالة مفتوحة لـPUBLIC بالافتراض", () => {
    expect(legacy.functions.length).toBeGreaterThan(100);
    expect(diff(legacy.functions, strict.functions)).toEqual({ only_first: [], only_second: [] });
    expect(diff(legacy.functions, strictNoPublic.functions)).toEqual({ only_first: [], only_second: [] });
  });

  it("التسلسلات: المنح نفسها", () => {
    expect(diff(legacy.sequences, strict.sequences)).toEqual({ only_first: [], only_second: [] });
    expect(diff(legacy.sequences, strictNoPublic.sequences)).toEqual({ only_first: [], only_second: [] });
  });
});
