import "server-only";
/**
 * المنفّذ المحلي فوق PGlite (src/lib/db/local/instance.ts): كل نداء معاملة واحدة بدور المنفّذ
 * ومطالباته (set local role ثم request.jwt.claims) فتسري RLS والصلاحيات كما في Supabase، والنتيجة
 * JSON من Postgres نفسه (row_to_json) فتطابق ما يرجعه PostgREST: الأوقات نص ISO، والأرقام أرقام.
 *
 * - الأسماء (جداول وأعمدة ودوال ومعاملات) تُتحقق من pg_catalog ومن RPC_ARGS في src/lib/db/types.ts قبل
 *   أي SQL، والقيم كلها معاملات ($n)، فلا حقن.
 * - rpc بمعاملات مسماة كما يفعل PostgREST: json_to_record($1) بأنواع معاملات الدالة، ثم
 *   fn(p_a => _a.p_a, ...). ونوع الرجوع يُقرأ مرة من pg_proc وpg_type: صف مركّب ← كائن، وsetof ← مصفوفة،
 *   وقيمة ← قيمة، وvoid ← null.
 * - eq وneq بقيمة null تصيران is null وis not null، وin لا تقبل null، وcontains: مصفوفة لعمود مصفوفة،
 *   وكائن لعمود jsonb (مثل المنفّذ الآخر). update وdelete بلا مرشح يُرفضان.
 */
import { toDbError } from "../errors";
import { localDb, type LocalDb } from "../local/instance";
import { RPC_ARGS, type RpcArgs, type RpcName, type RpcReturns, type TableName, type Tables } from "../types";
import { DbError, type Actor, type Executor, type Filter, type SelectSpec } from "./types";

// ===================================================================================
// الفهرس من pg_catalog
// ===================================================================================

export interface ColumnInfo {
  name: string;
  /** format_type: «text[]»، «timestamp with time zone» … */
  type: string;
  typname: string;
  /** typcategory: A مصفوفة … */
  category: string;
}

export type ReturnShape = "composite" | "scalar" | "void" | "set_composite" | "set_scalar";

export interface FunctionInfo {
  name: string;
  args: { name: string; type: string; required: boolean }[];
  returns: ReturnShape;
}

export interface LocalCatalog {
  tables: ReadonlyMap<string, ReadonlyMap<string, ColumnInfo>>;
  functions: ReadonlyMap<string, FunctionInfo>;
}

const CATALOG_COLUMNS_SQL = `
select c.relname as table_name, a.attname as column_name, format_type(a.atttypid, a.atttypmod) as data_type,
  t.typname, t.typcategory::text as category
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
join pg_type t on t.oid = a.atttypid
where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p', 'f')
order by c.relname, a.attnum`;

const CATALOG_FUNCTIONS_SQL = `
select p.proname as name, p.proretset as returns_set, p.pronargs::int as nargs, p.pronargdefaults::int as ndefaults,
  coalesce(p.proargnames, '{}'::text[]) as arg_names,
  coalesce(p.proargmodes::text[], '{}'::text[]) as arg_modes,
  coalesce((select array_agg(format_type(u.t, null) order by u.o) from unnest(p.proargtypes) with ordinality as u(t, o)), '{}'::text[]) as arg_types,
  rt.typtype::text as ret_typtype, rt.typname as ret_typname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
join pg_type rt on rt.oid = p.prorettype
where n.nspname = 'public' and p.prokind = 'f'
order by p.oid`;

interface FunctionRow {
  name: string;
  returns_set: boolean;
  nargs: number;
  ndefaults: number;
  arg_names: string[];
  arg_modes: string[];
  arg_types: string[];
  ret_typtype: string;
  ret_typname: string;
}

export function functionInfo(row: FunctionRow): FunctionInfo {
  // أسماء معاملات الإدخال (i وb وv) بترتيبها، وأنواعها من proargtypes بالترتيب نفسه
  const inputNames = row.arg_modes.length === 0 ? row.arg_names.slice(0, row.nargs) : row.arg_names.filter((_, i) => ["i", "b", "v"].includes(row.arg_modes[i]));
  const firstDefault = row.nargs - row.ndefaults;
  const args = row.arg_types.map((type, i) => ({ name: inputNames[i] ?? "", type, required: i < firstDefault }));
  const composite = row.ret_typtype === "c" || row.ret_typname === "record";
  const returns: ReturnShape = row.returns_set
    ? composite
      ? "set_composite"
      : "set_scalar"
    : row.ret_typname === "void"
      ? "void"
      : composite
        ? "composite"
        : "scalar";
  return { name: row.name, args, returns };
}

const catalogs = new WeakMap<LocalDb, Promise<LocalCatalog>>();

/** الفهرس مرة لكل قاعدة (بصلاحية المالك) */
export function loadCatalog(db: LocalDb): Promise<LocalCatalog> {
  let catalog = catalogs.get(db);
  if (!catalog) {
    catalog = (async () => {
      const tables = new Map<string, Map<string, ColumnInfo>>();
      const columns = await db.query<{ table_name: string; column_name: string; data_type: string; typname: string; category: string }>(CATALOG_COLUMNS_SQL);
      for (const c of columns) {
        if (!tables.has(c.table_name)) tables.set(c.table_name, new Map());
        tables.get(c.table_name)!.set(c.column_name, { name: c.column_name, type: c.data_type, typname: c.typname, category: c.category });
      }
      const functions = new Map<string, FunctionInfo>();
      for (const row of await db.query<FunctionRow>(CATALOG_FUNCTIONS_SQL)) {
        // أول تعريف للاسم (دوال الواجهة بلا تحميل زائد)
        if (!functions.has(row.name)) functions.set(row.name, functionInfo(row));
      }
      return { tables, functions };
    })();
    catalog.catch(() => catalogs.delete(db));
    catalogs.set(db, catalog);
  }
  return catalog;
}

// ===================================================================================
// بناء SQL (دوال صافية — تُختبر بلا قاعدة)
// ===================================================================================

export interface BuiltQuery {
  sql: string;
  params: unknown[];
}

function ident(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function tableColumns(catalog: LocalCatalog, table: string): ReadonlyMap<string, ColumnInfo> {
  const cols = catalog.tables.get(table);
  if (!cols) throw new DbError("unknown_table", "PGRST205", table);
  return cols;
}

function columnOf(cols: ReadonlyMap<string, ColumnInfo>, table: string, column: string): ColumnInfo {
  const col = cols.get(column);
  if (!col) throw new DbError("unknown_column", "42703", `${table}.${column}`);
  return col;
}

function invalidFilter(f: Filter, why: string): DbError {
  return new DbError("invalid_filter", "PGRST100", `${f.column} ${f.op}: ${why}`);
}

function isJsonColumn(col: ColumnInfo): boolean {
  return col.typname === "jsonb" || col.typname === "json";
}

function nonNegativeInt(value: number, label: string): number {
  if (!Number.isInteger(value) || value < 0) throw new DbError("invalid_range", "PGRST103", `${label}=${value}`);
  return value;
}

function filterSql(f: Filter, cols: ReadonlyMap<string, ColumnInfo>, table: string, params: unknown[], prefix: string): string {
  const col = columnOf(cols, table, f.column);
  const c = `${prefix}${ident(col.name)}`;
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  const scalar = () => {
    if (f.value === null || f.value === undefined) throw invalidFilter(f, "قيمة null");
    return add(f.value);
  };
  switch (f.op) {
    case "eq":
      return f.value === null ? `${c} is null` : `${c} = ${scalar()}`;
    case "neq":
      return f.value === null ? `${c} is not null` : `${c} <> ${scalar()}`;
    case "gt":
      return `${c} > ${scalar()}`;
    case "gte":
      return `${c} >= ${scalar()}`;
    case "lt":
      return `${c} < ${scalar()}`;
    case "lte":
      return `${c} <= ${scalar()}`;
    case "in": {
      if (!Array.isArray(f.value)) throw invalidFilter(f, "مصفوفة متوقعة");
      if (f.value.some((v) => v === null || v === undefined)) throw invalidFilter(f, "null داخل القائمة");
      return f.value.length === 0 ? "false" : `${c} in (${f.value.map(add).join(", ")})`;
    }
    case "is":
      if (f.value === null) return `${c} is null`;
      if (f.value === true) return `${c} is true`;
      if (f.value === false) return `${c} is false`;
      throw invalidFilter(f, "null أو true أو false");
    case "like":
    case "ilike":
      if (typeof f.value !== "string") throw invalidFilter(f, "نص متوقع");
      // PostgREST يقبل * بدل %
      return `${c} ${f.op} ${add(f.value.replace(/\*/g, "%"))}`;
    case "contains":
      if (isJsonColumn(col)) {
        if (!f.value || typeof f.value !== "object" || Array.isArray(f.value)) throw invalidFilter(f, "كائن لعمود jsonb");
        return `${c}::jsonb @> ${add(JSON.stringify(f.value))}::jsonb`;
      }
      if (col.category === "A") {
        if (!Array.isArray(f.value)) throw invalidFilter(f, "مصفوفة لعمود مصفوفة");
        return `${c} @> ${add(f.value)}`;
      }
      throw invalidFilter(f, "العمود ليس مصفوفة ولا jsonb");
    default:
      throw invalidFilter(f, "عامل غير معروف");
  }
}

function whereSql(filters: readonly Filter[] | undefined, cols: ReadonlyMap<string, ColumnInfo>, table: string, params: unknown[], prefix = ""): string {
  if (!filters || filters.length === 0) return "";
  return ` where ${filters.map((f) => filterSql(f, cols, table, params, prefix)).join(" and ")}`;
}

export function buildSelect(table: string, spec: SelectSpec<Record<string, unknown>>, catalog: LocalCatalog): BuiltQuery {
  const cols = tableColumns(catalog, table);
  const list = spec.columns && spec.columns.length > 0 ? spec.columns.map((c) => ident(columnOf(cols, table, c).name)).join(", ") : "*";
  const params: unknown[] = [];
  const where = whereSql(spec.filters, cols, table, params);
  const order =
    spec.order && spec.order.length > 0
      ? ` order by ${spec.order
          .map((o) => {
            const name = ident(columnOf(cols, table, o.column).name);
            const nulls = o.nullsFirst === undefined ? "" : o.nullsFirst ? " nulls first" : " nulls last";
            return `${name} ${o.ascending === false ? "desc" : "asc"}${nulls}`;
          })
          .join(", ")}`
      : "";
  const limit = spec.limit !== undefined ? ` limit ${nonNegativeInt(spec.limit, "limit")}` : "";
  const offset = spec.offset ? ` offset ${nonNegativeInt(spec.offset, "offset")}` : "";
  return { sql: `select row_to_json(_t)::text as j from (select ${list} from public.${ident(table)}${where}${order}${limit}${offset}) as _t`, params };
}

export function buildCount(table: string, filters: readonly Filter[] | undefined, catalog: LocalCatalog): BuiltQuery {
  const cols = tableColumns(catalog, table);
  const params: unknown[] = [];
  return { sql: `select count(*)::int as n from public.${ident(table)}${whereSql(filters, cols, table, params)}`, params };
}

function definedKeys(row: Record<string, unknown>): string[] {
  return Object.keys(row).filter((k) => row[k] !== undefined);
}

function pick(row: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(keys.map((k) => [k, row[k]]));
}

/**
 * الإدراج (والإدراج مع التحديث): الصفوف بنفس الأعمدة في أمر واحد من json_populate_recordset، والعمود
 * الغائب يأخذ قيمته الافتراضية (مثل defaultToNull: false في المنفّذ الآخر).
 */
export function buildInsert(table: string, rows: readonly Record<string, unknown>[], catalog: LocalCatalog, onConflict?: readonly string[]): BuiltQuery[] {
  const cols = tableColumns(catalog, table);
  const groups = new Map<string, { keys: string[]; rows: Record<string, unknown>[] }>();
  for (const row of rows) {
    const keys = definedKeys(row);
    for (const k of keys) columnOf(cols, table, k);
    const signature = keys.join("\u0000");
    if (!groups.has(signature)) groups.set(signature, { keys, rows: [] });
    groups.get(signature)!.rows.push(row);
  }
  const conflict = onConflict?.map((c) => columnOf(cols, table, c).name);
  const target = `public.${ident(table)}`;
  const queries: BuiltQuery[] = [];
  for (const group of groups.values()) {
    if (group.keys.length === 0) {
      for (let i = 0; i < group.rows.length; i++) {
        queries.push({ sql: `with _w as (insert into ${target} default values returning *) select row_to_json(_w)::text as j from _w`, params: [] });
      }
      continue;
    }
    const list = group.keys.map(ident).join(", ");
    let body = `insert into ${target} (${list}) select ${list} from json_populate_recordset(null::${target}, $1::json)`;
    if (conflict) {
      // PostgREST (resolution=merge-duplicates) يكتب do update دائماً، فحمولة بأعمدة القيد وحدها تعيد الصف
      // الموجود أيضاً وتحتاج صلاحية UPDATE وسياسته، لا do nothing الذي يخفي الصف ويتجاوز الصلاحية
      const updatable = group.keys.filter((k) => !conflict.includes(k));
      const assigned = updatable.length > 0 ? updatable : group.keys.filter((k) => conflict.includes(k));
      body += ` on conflict (${conflict.map(ident).join(", ")}) do update set ${assigned.map((k) => `${ident(k)} = excluded.${ident(k)}`).join(", ")}`;
    }
    queries.push({
      sql: `with _w as (${body} returning *) select row_to_json(_w)::text as j from _w`,
      params: [JSON.stringify(group.rows.map((r) => pick(r, group.keys)))],
    });
  }
  return queries;
}

function requireFilters(filters: readonly Filter[], what: string): void {
  if (!filters || filters.length === 0) throw new DbError("filters_required", "21000", what);
}

export function buildUpdate(table: string, patch: Record<string, unknown>, filters: readonly Filter[], catalog: LocalCatalog): BuiltQuery {
  const cols = tableColumns(catalog, table);
  const keys = definedKeys(patch);
  if (keys.length === 0) throw new DbError("empty_patch", "PGRST100", table);
  for (const k of keys) columnOf(cols, table, k);
  requireFilters(filters, `update ${table}`);
  const params: unknown[] = [JSON.stringify(pick(patch, keys))];
  const where = whereSql(filters, cols, table, params, "_t.");
  const target = `public.${ident(table)}`;
  const set = keys.map((k) => `${ident(k)} = _p.${ident(k)}`).join(", ");
  return {
    sql: `with _w as (update ${target} as _t set ${set} from json_populate_record(null::${target}, $1::json) as _p${where} returning _t.*) select row_to_json(_w)::text as j from _w`,
    params,
  };
}

export function buildDelete(table: string, filters: readonly Filter[], catalog: LocalCatalog): BuiltQuery {
  const cols = tableColumns(catalog, table);
  requireFilters(filters, `delete ${table}`);
  const params: unknown[] = [];
  const where = whereSql(filters, cols, table, params, "_t.");
  return { sql: `with _w as (delete from public.${ident(table)} as _t${where} returning 1) select count(*)::int as n from _w`, params };
}

export interface BuiltRpc extends BuiltQuery {
  returns: ReturnShape;
}

export function buildRpc(fn: string, args: Record<string, unknown> | undefined, catalog: LocalCatalog): BuiltRpc {
  if (!Object.prototype.hasOwnProperty.call(RPC_ARGS, fn)) throw new DbError("unknown_function", "PGRST202", fn);
  const info = catalog.functions.get(fn);
  if (!info) throw new DbError("unknown_function", "PGRST202", fn);
  const declared = new Set<string>(RPC_ARGS[fn as RpcName]);
  const given = Object.entries(args ?? {}).filter(([, v]) => v !== undefined);
  for (const [name] of given) {
    if (!declared.has(name) || !info.args.some((a) => a.name === name)) throw new DbError("unknown_argument", "PGRST202", `${fn}(${name})`);
  }
  for (const a of info.args) {
    if (a.required && !given.some(([name]) => name === a.name)) throw new DbError("missing_argument", "PGRST202", `${fn}(${a.name})`);
  }
  const call = `public.${ident(fn)}(${given.map(([name]) => `${ident(name)} => _a.${ident(name)}`).join(", ")})`;
  const defs = given.map(([name]) => `${ident(name)} ${info.args.find((a) => a.name === name)!.type}`).join(", ");
  const source = given.length > 0 ? `json_to_record($1::json) as _a(${defs})` : "";
  const params = given.length > 0 ? [JSON.stringify(Object.fromEntries(given))] : [];
  let sql: string;
  switch (info.returns) {
    case "composite":
    case "set_composite":
      sql = source ? `select row_to_json(_r)::text as j from ${source}, lateral ${call} as _r` : `select row_to_json(_r)::text as j from ${call} as _r`;
      break;
    case "set_scalar":
      sql = source ? `select to_json(_r)::text as j from ${source}, lateral ${call} as _r` : `select to_json(_r)::text as j from ${call} as _r`;
      break;
    case "scalar":
      sql = `select to_json(${call})::text as j${source ? ` from ${source}` : ""}`;
      break;
    case "void":
      sql = `select (${call}) is null as j${source ? ` from ${source}` : ""}`;
      break;
  }
  return { sql, params, returns: info.returns };
}

function parseJson(text: unknown): unknown {
  return typeof text === "string" ? JSON.parse(text) : null;
}

/** شكل الرد كما في PostgREST */
export function parseRpcRows(rows: readonly { j: unknown }[], returns: ReturnShape): unknown {
  switch (returns) {
    case "set_composite":
    case "set_scalar":
      return rows.map((r) => parseJson(r.j));
    case "composite":
    case "scalar":
      return rows.length > 0 ? parseJson(rows[0].j) : null;
    case "void":
      return null;
  }
}

// ===================================================================================
// المنفّذ
// ===================================================================================

export interface LocalExecutorOptions {
  /** قاعدة بعينها (للاختبارات)، والافتراضي النسخة المشتركة localDb() */
  db?: LocalDb | (() => Promise<LocalDb>);
}

export function createLocalExecutor(actor: Actor, options: LocalExecutorOptions = {}): Executor {
  const getDb = async (): Promise<LocalDb> => (typeof options.db === "function" ? options.db() : (options.db ?? localDb()));

  /** يبني الأوامر من الفهرس (والأسماء تُرفض قبل أي معاملة)، ثم ينفذها كلها في معاملة واحدة */
  async function run<R>(build: (catalog: LocalCatalog) => BuiltQuery[], parse: (results: Record<string, unknown>[][]) => R): Promise<R> {
    try {
      const db = await getDb();
      const queries = build(await loadCatalog(db));
      const results = await db.as(actor, async (q) => {
        const out: Record<string, unknown>[][] = [];
        for (const query of queries) out.push(await q<Record<string, unknown>>(query.sql, query.params));
        return out;
      });
      return parse(results);
    } catch (error) {
      throw toDbError(error);
    }
  }

  const rowsOf = (results: Record<string, unknown>[][]) => results.flat().map((r) => parseJson(r.j));
  const countOf = (results: Record<string, unknown>[][]) => Number(results[0]?.[0]?.n ?? 0);

  const executor: Executor = {
    driver: "local",
    actor,

    rpc<N extends RpcName>(fn: N, args: RpcArgs<N>): Promise<RpcReturns<N>> {
      let returns: ReturnShape = "scalar";
      return run(
        (catalog) => {
          const built = buildRpc(fn, args as Record<string, unknown>, catalog);
          returns = built.returns;
          return [built];
        },
        (results) => parseRpcRows(results[0] as { j: unknown }[], returns) as RpcReturns<N>,
      );
    },

    select<N extends TableName>(table: N, spec: SelectSpec<Tables[N]> = {}): Promise<Tables[N][]> {
      return run(
        (catalog) => [buildSelect(table, spec as unknown as SelectSpec<Record<string, unknown>>, catalog)],
        (results) => rowsOf(results) as Tables[N][],
      );
    },

    async selectOne<N extends TableName>(table: N, spec: SelectSpec<Tables[N]> = {}): Promise<Tables[N] | null> {
      const rows = await executor.select(table, { ...spec, limit: 1 });
      return rows[0] ?? null;
    },

    count<N extends TableName>(table: N, filters?: readonly Filter[]): Promise<number> {
      return run((catalog) => [buildCount(table, filters, catalog)], countOf);
    },

    insert<N extends TableName>(table: N, rows: Partial<Tables[N]> | readonly Partial<Tables[N]>[]): Promise<Tables[N][]> {
      const list = (Array.isArray(rows) ? rows : [rows]) as Record<string, unknown>[];
      return run(
        (catalog) => buildInsert(table, list, catalog),
        (results) => rowsOf(results) as Tables[N][],
      );
    },

    update<N extends TableName>(table: N, patch: Partial<Tables[N]>, filters: readonly Filter[]): Promise<Tables[N][]> {
      return run(
        (catalog) => [buildUpdate(table, patch as Record<string, unknown>, filters, catalog)],
        (results) => rowsOf(results) as Tables[N][],
      );
    },

    upsert<N extends TableName>(table: N, rows: readonly Partial<Tables[N]>[], onConflict: string): Promise<Tables[N][]> {
      const conflict = onConflict
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
      return run(
        (catalog) => {
          if (conflict.length === 0) throw new DbError("on_conflict_required", "PGRST100", table);
          return buildInsert(table, rows as unknown as Record<string, unknown>[], catalog, conflict);
        },
        (results) => rowsOf(results) as Tables[N][],
      );
    },

    delete<N extends TableName>(table: N, filters: readonly Filter[]): Promise<number> {
      return run((catalog) => [buildDelete(table, filters, catalog)], countOf);
    },
  };
  return executor;
}
