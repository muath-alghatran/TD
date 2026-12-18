/**
 * تقييم SelectSpec على صفوف في الذاكرة — لقراءة البذرة (وقت البناء بلا Supabase، والرجوع إليها عند خطأ
 * Supabase) بنفس دلالة المنفّذين: null لا يطابق المقارنات، والترتيب الافتراضي nulls last تصاعدياً
 * وnulls first تنازلياً كما في Postgres، وlike بـ % و_ (و* كما يقبلها PostgREST)، وcontains للمصفوفة
 * والكائن. النتيجة نسخ مستقلة، فلا يعدّل أحد ثوابت src/data.
 */
import type { Filter, OrderBy, SelectSpec } from "../exec/types";

type Row = Record<string, unknown>;

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function compare(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  const x = String(a);
  const y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** احتواء jsonb (@>): كل مفتاح في المطلوب موجود بقيمته، وكل عنصر مصفوفة مطلوب موجود */
function jsonContains(target: unknown, wanted: unknown): boolean {
  if (Array.isArray(wanted)) {
    if (!Array.isArray(target)) return false;
    return wanted.every((w) => target.some((t) => jsonContains(t, w)));
  }
  if (wanted !== null && typeof wanted === "object") {
    if (target === null || typeof target !== "object" || Array.isArray(target)) return false;
    return Object.entries(wanted).every(([k, v]) => k in (target as Row) && jsonContains((target as Row)[k], v));
  }
  return equal(target, wanted);
}

function likeRegex(pattern: string, insensitive: boolean): RegExp {
  const body = [...pattern]
    .map((ch) => (ch === "%" || ch === "*" ? ".*" : ch === "_" ? "." : ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("");
  return new RegExp(`^${body}$`, insensitive ? "is" : "s");
}

export function matchesFilter(row: Row, f: Filter): boolean {
  const v = row[f.column];
  switch (f.op) {
    case "eq":
      return f.value === null ? v === null || v === undefined : v !== null && v !== undefined && equal(v, f.value);
    case "neq":
      return f.value === null ? v !== null && v !== undefined : v !== null && v !== undefined && !equal(v, f.value);
    case "gt":
      return v !== null && v !== undefined && compare(v, f.value) > 0;
    case "gte":
      return v !== null && v !== undefined && compare(v, f.value) >= 0;
    case "lt":
      return v !== null && v !== undefined && compare(v, f.value) < 0;
    case "lte":
      return v !== null && v !== undefined && compare(v, f.value) <= 0;
    case "in":
      return Array.isArray(f.value) && v !== null && v !== undefined && f.value.some((x) => equal(v, x));
    case "is":
      return f.value === null ? v === null || v === undefined : v === f.value;
    case "like":
    case "ilike":
      return typeof v === "string" && typeof f.value === "string" && likeRegex(f.value, f.op === "ilike").test(v);
    case "contains":
      return Array.isArray(f.value) ? Array.isArray(v) && f.value.every((x) => v.some((y) => equal(x, y))) : jsonContains(v, f.value);
    default:
      return false;
  }
}

function orderCompare<T>(order: readonly OrderBy<T>[]): (a: Row, b: Row) => number {
  return (a, b) => {
    for (const o of order) {
      const asc = o.ascending !== false;
      const nullsFirst = o.nullsFirst ?? !asc;
      const x = a[o.column];
      const y = b[o.column];
      const xNull = x === null || x === undefined;
      const yNull = y === null || y === undefined;
      if (xNull || yNull) {
        if (xNull && yNull) continue;
        return xNull === nullsFirst ? -1 : 1;
      }
      const c = compare(x, y);
      if (c !== 0) return asc ? c : -c;
    }
    return 0;
  };
}

export function applySpec<T>(rows: readonly T[], spec: SelectSpec<T> = {}): T[] {
  let out = (rows as readonly Row[]).filter((r) => (spec.filters ?? []).every((f) => matchesFilter(r, f)));
  if (spec.order && spec.order.length > 0) out = [...out].sort(orderCompare(spec.order));
  if (spec.offset) out = out.slice(spec.offset);
  if (spec.limit !== undefined) out = out.slice(0, spec.limit);
  const columns = spec.columns && spec.columns.length > 0 ? (spec.columns as readonly string[]) : null;
  return out.map((r) => structuredClone(columns ? Object.fromEntries(columns.map((c) => [c, r[c]])) : r)) as T[];
}
