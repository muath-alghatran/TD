import "server-only";
/**
 * المنفّذ فوق supabase-js (PostgREST وRPC). يترجم المواصفات إلى نداءات الباني نفسها، فيُختبر بعميل
 * مقلّد يسجّل النداءات. الأسماء تُتحقق قبل الإرسال: الجداول والأعمدة معرّفات بسيطة (فلا تدخل صيغة
 * PostgREST من الفاصلة والأقواس والنقطتين)، والدوال ومعاملاتها من RPC_ARGS في src/lib/db/types.ts،
 * وPostgREST يرفض ما لا يعرفه. أخطاء PostgREST والشبكة تصير DbError بالرسالة والرمز.
 *
 * نفس قواعد المنفّذ المحلي: eq/neq بقيمة null ← is null/is not null، وin بلا null، وcontains: مصفوفة
 * لعمود مصفوفة (حرفية Postgres مقتبسة) وكائن لعمود jsonb، وupdate/delete بلا مرشح يُرفضان، والعمود الغائب
 * في الإدراج يأخذ قيمته الافتراضية (defaultToNull: false). وselect بلا limit (أو بlimit أكبر من حد PostgREST) يقرأ
 * الصفوف صفحات بحد PostgREST (db-max-rows الافتراضي 1000).
 */
import { toDbError } from "../errors";
import { RPC_ARGS, type RpcArgs, type RpcName, type RpcReturns, type TableName, type Tables } from "../types";
import { DbError, type Actor, type Executor, type Filter, type SelectSpec } from "./types";

export interface PostgrestResultLike {
  data: unknown;
  error: { message: string; code?: string; details?: string | null; hint?: string | null } | null;
  count?: number | null;
}

/** ما يلزم المنفّذ من باني PostgREST في supabase-js — والعميل المقلّد في الاختبار يطبقه */
export interface QueryLike extends PromiseLike<PostgrestResultLike> {
  select(columns?: string, options?: { count?: "exact"; head?: boolean }): QueryLike;
  eq(column: string, value: unknown): QueryLike;
  neq(column: string, value: unknown): QueryLike;
  gt(column: string, value: unknown): QueryLike;
  gte(column: string, value: unknown): QueryLike;
  lt(column: string, value: unknown): QueryLike;
  lte(column: string, value: unknown): QueryLike;
  in(column: string, values: readonly unknown[]): QueryLike;
  is(column: string, value: null | boolean): QueryLike;
  like(column: string, pattern: string): QueryLike;
  ilike(column: string, pattern: string): QueryLike;
  contains(column: string, value: unknown): QueryLike;
  filter(column: string, operator: string, value: unknown): QueryLike;
  not(column: string, operator: string, value: unknown): QueryLike;
  order(column: string, options: { ascending: boolean; nullsFirst?: boolean }): QueryLike;
  range(from: number, to: number): QueryLike;
}

export interface TableLike {
  select(columns?: string, options?: { count?: "exact"; head?: boolean }): QueryLike;
  insert(rows: readonly object[], options?: { defaultToNull?: boolean }): QueryLike;
  update(patch: object): QueryLike;
  upsert(rows: readonly object[], options?: { onConflict?: string; defaultToNull?: boolean }): QueryLike;
  delete(options?: { count?: "exact" }): QueryLike;
}

export interface SupabaseLike {
  from(table: string): TableLike;
  rpc(fn: string, args?: object): PromiseLike<PostgrestResultLike>;
}

/** حد صفحة القراءة (db-max-rows الافتراضي في Supabase) */
export const PAGE_SIZE = 1000;

const IDENT = /^[a-z_][a-z0-9_]*$/;

function checkIdent(name: string, kind: "table" | "column"): string {
  if (typeof name !== "string" || !IDENT.test(name)) {
    throw kind === "table" ? new DbError("unknown_table", "PGRST205", String(name)) : new DbError("unknown_column", "42703", String(name));
  }
  return name;
}

function invalidFilter(f: Filter, why: string): DbError {
  return new DbError("invalid_filter", "PGRST100", `${f.column} ${f.op}: ${why}`);
}

/** حرفية مصفوفة Postgres بعناصر مقتبسة: {"أ","ب ج"} */
export function pgArrayLiteral(values: readonly unknown[]): string {
  return `{${values.map((v) => `"${String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join(",")}}`;
}

/** القيمة في رابط PostgREST: الكائن نص JSON، والتاريخ ISO */
function urlValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (value !== null && typeof value === "object") return JSON.stringify(value);
  return value;
}

export function applyFilter(q: QueryLike, f: Filter): QueryLike {
  const c = checkIdent(f.column, "column");
  const scalar = () => {
    if (f.value === null || f.value === undefined) throw invalidFilter(f, "قيمة null");
    return urlValue(f.value);
  };
  switch (f.op) {
    case "eq":
      return f.value === null ? q.is(c, null) : q.eq(c, scalar());
    case "neq":
      return f.value === null ? q.not(c, "is", null) : q.neq(c, scalar());
    case "gt":
      return q.gt(c, scalar());
    case "gte":
      return q.gte(c, scalar());
    case "lt":
      return q.lt(c, scalar());
    case "lte":
      return q.lte(c, scalar());
    case "in":
      if (!Array.isArray(f.value)) throw invalidFilter(f, "مصفوفة متوقعة");
      if (f.value.some((v) => v === null || v === undefined)) throw invalidFilter(f, "null داخل القائمة");
      return q.in(c, f.value.map(urlValue));
    case "is":
      if (f.value === null || f.value === true || f.value === false) return q.is(c, f.value);
      throw invalidFilter(f, "null أو true أو false");
    case "like":
      if (typeof f.value !== "string") throw invalidFilter(f, "نص متوقع");
      return q.like(c, f.value);
    case "ilike":
      if (typeof f.value !== "string") throw invalidFilter(f, "نص متوقع");
      return q.ilike(c, f.value);
    case "contains":
      if (Array.isArray(f.value)) return q.filter(c, "cs", pgArrayLiteral(f.value));
      if (f.value && typeof f.value === "object") return q.contains(c, f.value);
      throw invalidFilter(f, "مصفوفة أو كائن");
    default:
      throw invalidFilter(f, "عامل غير معروف");
  }
}

/** يتحقق من المرشحات كلها قبل بناء أي نداء (فلا يبدأ باني لمواصفة مرفوضة) */
const VALIDATOR: QueryLike = new Proxy({} as QueryLike, { get: (_, name) => (name === "then" ? undefined : () => VALIDATOR) });

export function validateFilters(filters: readonly Filter[] | undefined): void {
  for (const f of filters ?? []) applyFilter(VALIDATOR, f);
}

export function applyFilters(q: QueryLike, filters: readonly Filter[] | undefined): QueryLike {
  let out = q;
  for (const f of filters ?? []) out = applyFilter(out, f);
  return out;
}

function columnList(columns: readonly string[] | undefined): string {
  return columns && columns.length > 0 ? columns.map((c) => checkIdent(c, "column")).join(",") : "*";
}

function rowKeys(rows: readonly object[]): void {
  for (const row of rows) for (const key of Object.keys(row)) checkIdent(key, "column");
}

function requireFilters(filters: readonly Filter[], what: string): void {
  if (!filters || filters.length === 0) throw new DbError("filters_required", "21000", what);
}

function nonNegativeInt(value: number, label: string): number {
  if (!Number.isInteger(value) || value < 0) throw new DbError("invalid_range", "PGRST103", `${label}=${value}`);
  return value;
}

async function result(q: PromiseLike<PostgrestResultLike>): Promise<PostgrestResultLike> {
  let res: PostgrestResultLike;
  try {
    res = await q;
  } catch (error) {
    throw toDbError(error);
  }
  if (res.error) throw toDbError(res.error);
  return res;
}

function withoutUndefined(args: object | undefined): Record<string, unknown> {
  return Object.fromEntries(Object.entries(args ?? {}).filter(([, v]) => v !== undefined));
}

export function createSupabaseExecutor(client: SupabaseLike, actor: Actor): Executor {
  async function selectRows(table: string, spec: SelectSpec<Record<string, unknown>>): Promise<unknown[]> {
    checkIdent(table, "table");
    const columns = columnList(spec.columns);
    validateFilters(spec.filters);
    const order = (spec.order ?? []).map((o) => ({
      column: checkIdent(o.column, "column"),
      options: { ascending: o.ascending ?? true, ...(o.nullsFirst === undefined ? {} : { nullsFirst: o.nullsFirst }) },
    }));
    const build = () => {
      let q = applyFilters(client.from(table).select(columns), spec.filters);
      for (const o of order) q = q.order(o.column, o.options);
      return q;
    };
    const offset = spec.offset === undefined ? 0 : nonNegativeInt(spec.offset, "offset");
    const limit = spec.limit === undefined ? Number.POSITIVE_INFINITY : nonNegativeInt(spec.limit, "limit");
    if (limit === 0) return [];
    // صفحات بحد PostgREST (db-max-rows): limit أكبر منه يُكمل بصفحات بدل أن يُقتطع صامتاً عند 1000
    const rows: unknown[] = [];
    for (let from = offset; rows.length < limit; from += PAGE_SIZE) {
      const size = Math.min(PAGE_SIZE, limit - rows.length);
      const page = ((await result(build().range(from, from + size - 1))).data as unknown[]) ?? [];
      rows.push(...page);
      if (page.length < size) break;
    }
    return rows;
  }

  const executor: Executor = {
    driver: "supabase",
    actor,

    async rpc<N extends RpcName>(fn: N, args: RpcArgs<N>): Promise<RpcReturns<N>> {
      if (!Object.prototype.hasOwnProperty.call(RPC_ARGS, fn)) throw new DbError("unknown_function", "PGRST202", String(fn));
      const declared = new Set<string>(RPC_ARGS[fn]);
      const body = withoutUndefined(args as object);
      for (const name of Object.keys(body)) {
        if (!declared.has(name)) throw new DbError("unknown_argument", "PGRST202", `${fn}(${name})`);
      }
      return ((await result(client.rpc(fn, body))).data ?? null) as RpcReturns<N>;
    },

    async select<N extends TableName>(table: N, spec: SelectSpec<Tables[N]> = {}): Promise<Tables[N][]> {
      return (await selectRows(table, spec as unknown as SelectSpec<Record<string, unknown>>)) as Tables[N][];
    },

    async selectOne<N extends TableName>(table: N, spec: SelectSpec<Tables[N]> = {}): Promise<Tables[N] | null> {
      const rows = await executor.select(table, { ...spec, limit: 1 });
      return rows[0] ?? null;
    },

    async count<N extends TableName>(table: N, filters?: readonly Filter[]): Promise<number> {
      checkIdent(table, "table");
      validateFilters(filters);
      const q = applyFilters(client.from(table).select("*", { count: "exact", head: true }), filters);
      return (await result(q)).count ?? 0;
    },

    async insert<N extends TableName>(table: N, rows: Partial<Tables[N]> | readonly Partial<Tables[N]>[]): Promise<Tables[N][]> {
      checkIdent(table, "table");
      const list = (Array.isArray(rows) ? rows : [rows]) as object[];
      if (list.length === 0) return [];
      rowKeys(list);
      return (((await result(client.from(table).insert(list, { defaultToNull: false }).select())).data as unknown[]) ?? []) as Tables[N][];
    },

    async update<N extends TableName>(table: N, patch: Partial<Tables[N]>, filters: readonly Filter[]): Promise<Tables[N][]> {
      checkIdent(table, "table");
      const body = withoutUndefined(patch);
      if (Object.keys(body).length === 0) throw new DbError("empty_patch", "PGRST100", table);
      rowKeys([body]);
      requireFilters(filters, `update ${table}`);
      validateFilters(filters);
      const q = applyFilters(client.from(table).update(body), filters).select();
      return (((await result(q)).data as unknown[]) ?? []) as Tables[N][];
    },

    async upsert<N extends TableName>(table: N, rows: readonly Partial<Tables[N]>[], onConflict: string): Promise<Tables[N][]> {
      checkIdent(table, "table");
      const conflict = onConflict
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
      if (conflict.length === 0) throw new DbError("on_conflict_required", "PGRST100", table);
      for (const c of conflict) checkIdent(c, "column");
      if (rows.length === 0) return [];
      rowKeys(rows as object[]);
      const q = client.from(table).upsert(rows as object[], { onConflict: conflict.join(","), defaultToNull: false }).select();
      return (((await result(q)).data as unknown[]) ?? []) as Tables[N][];
    },

    async delete<N extends TableName>(table: N, filters: readonly Filter[]): Promise<number> {
      checkIdent(table, "table");
      requireFilters(filters, `delete ${table}`);
      validateFilters(filters);
      const q = applyFilters(client.from(table).delete({ count: "exact" }), filters);
      return (await result(q)).count ?? 0;
    },
  };
  return executor;
}
