import "server-only";
/**
 * قراءات قسم الكتالوج في لوحة التحكم (برومت v3.0 §5.6) بجلسة الموظف: صفوف أي مورد من مواصفة
 * src/lib/validation/admin/catalog.ts، وخيارات حقول الاختيار (الأنظمة والفئات والنقاط والخدمات والسيارات
 * والأجيال)، وسجل التعديلات content_versions بفاعلها. القراءة عبر المنفّذ بلا تخزين (اللوحة ترى آخر قيمة)،
 * والكتابة من src/lib/actions/admin/catalog.ts. الأشكال كائنات بسيطة تمر من مكوّن الخادم إلى العميل كما هي.
 */
import { searchableArabic } from "@/lib/arabic-text";
import {
  CATALOG_RESOURCES,
  CATALOG_TABLES,
  fieldOf,
  type Option,
  type OptionSource,
  type ResourceDef,
} from "@/lib/validation/admin/catalog";
import { eq, inList, type Executor } from "../exec/types";
import type { TableName } from "../types";

export type CatalogRow = Record<string, unknown>;

/** حجم صفحة القائمة */
export const CATALOG_PAGE_SIZE = 40;

function asTable(resource: ResourceDef): TableName {
  return resource.table as TableName;
}

/** قيمة مفتاح الصف كما تُرسل للقاعدة (الرقمي رقماً) */
function keyFilterValue(resource: ResourceDef, key: string): string | number {
  const field = fieldOf(resource, resource.pk);
  return field?.kind === "int" ? Number(key) : key;
}

export async function loadRows(db: Executor, resource: ResourceDef): Promise<CatalogRow[]> {
  const rows = (await db.select(asTable(resource))) as unknown as CatalogRow[];
  return sortRows(rows, resource.order);
}

function sortRows(rows: CatalogRow[], order: readonly string[]): CatalogRow[] {
  return [...rows].sort((a, b) => {
    for (const k of order) {
      const x = a[k];
      const y = b[k];
      if (x === y) continue;
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      if (typeof x === "number" && typeof y === "number") return x - y;
      return String(x).localeCompare(String(y), "ar");
    }
    return 0;
  });
}

export async function loadRow(db: Executor, resource: ResourceDef, key: string): Promise<CatalogRow | null> {
  const row = await db.selectOne(asTable(resource), { filters: [eq(resource.pk, keyFilterValue(resource, key))] });
  return (row as unknown as CatalogRow | null) ?? null;
}

/* ───────────── القائمة: بحث وفلاتر وصفحات من الخادم ───────────── */

export interface ListQuery {
  q: string;
  /** مفتاح الحقل ← القيمة المختارة («true» و«false» للمنطقي) */
  filters: Record<string, string>;
  page: number;
}

export interface ListPage {
  rows: CatalogRow[];
  total: number;
  /** عدد الصفوف قبل أي مرشح */
  all: number;
  page: number;
  pages: number;
}

function cellText(value: unknown): string {
  if (Array.isArray(value)) return value.join(" ");
  return value === null || value === undefined ? "" : String(value);
}

function matchesFilter(row: CatalogRow, field: string, wanted: string): boolean {
  const value = row[field];
  if (typeof value === "boolean") return String(value) === wanted;
  if (wanted === "none") return value === null || value === undefined;
  return cellText(value) === wanted;
}

export function filterRows(rows: readonly CatalogRow[], resource: ResourceDef, query: ListQuery): CatalogRow[] {
  const q = searchableArabic(query.q);
  return rows.filter((row) => {
    for (const [field, wanted] of Object.entries(query.filters)) {
      if (wanted && resource.filters.includes(field) && !matchesFilter(row, field, wanted)) return false;
    }
    if (q) return resource.search.some((k) => searchableArabic(cellText(row[k])).includes(q));
    return true;
  });
}

export function pageRows(rows: readonly CatalogRow[], page: number, size = CATALOG_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return { rows: rows.slice((current - 1) * size, current * size), page: current, pages };
}

export async function loadListPage(db: Executor, resource: ResourceDef, query: ListQuery): Promise<{ page: ListPage; all: CatalogRow[] }> {
  const all = await loadRows(db, resource);
  const filtered = filterRows(all, resource, query);
  const paged = pageRows(filtered, query.page);
  return { all, page: { rows: paged.rows, total: filtered.length, all: all.length, page: paged.page, pages: paged.pages } };
}

/** القيم المميزة لحقل في الصفوف (لمرشح القائمة حين لا خيارات ثابتة له) */
export function distinctValues(rows: readonly CatalogRow[], field: string): string[] {
  return [...new Set(rows.map((r) => r[field]).filter((v): v is string => typeof v === "string" && v !== ""))].sort((a, b) => a.localeCompare(b, "ar"));
}

/* ───────────── الخيارات ───────────── */

export type OptionMap = Partial<Record<OptionSource, Option[]>>;

/** المصادر التي يحتاجها المورد (حقوله ومرشحاته) */
export function sourcesOf(resource: ResourceDef): OptionSource[] {
  return [...new Set(resource.fields.map((f) => f.source).filter((s): s is OptionSource => !!s))];
}

export async function loadOptions(db: Executor, sources: readonly OptionSource[]): Promise<OptionMap> {
  const want = new Set(sources);
  const out: OptionMap = {};
  const tasks: Promise<void>[] = [];
  if (want.has("systems")) {
    tasks.push(
      db.select("part_systems", { columns: ["key", "name", "sort"], order: [{ column: "sort" }] }).then((rows) => {
        out.systems = rows.map((r) => ({ value: r.key, label: r.name }));
      }),
    );
  }
  if (want.has("categories")) {
    tasks.push(
      db.select("part_categories", { columns: ["key", "name", "sort"], order: [{ column: "sort" }] }).then((rows) => {
        out.categories = rows.map((r) => ({ value: r.key, label: r.name }));
      }),
    );
  }
  if (want.has("zones")) {
    tasks.push(
      db.select("diagram_zones", { columns: ["id", "n", "name"], order: [{ column: "n" }] }).then((rows) => {
        out.zones = rows.map((r) => ({ value: r.id, label: `${r.n}. ${r.name}` }));
      }),
    );
  }
  if (want.has("services")) {
    tasks.push(
      db.select("services", { columns: ["slug", "name", "sort"], order: [{ column: "sort" }] }).then((rows) => {
        out.services = rows.map((r) => ({ value: r.slug, label: r.name }));
      }),
    );
  }
  if (want.has("vehicles") || want.has("generations")) {
    tasks.push(
      (async () => {
        const vehicles = await db.select("vehicles", { columns: ["slug", "brand_ar", "model_ar", "sort"], order: [{ column: "sort" }] });
        const names = new Map(vehicles.map((v) => [v.slug, `${v.brand_ar} ${v.model_ar}`]));
        if (want.has("vehicles")) out.vehicles = vehicles.map((v) => ({ value: v.slug, label: names.get(v.slug) ?? v.slug }));
        if (want.has("generations")) {
          const gens = await db.select("vehicle_generations", {
            columns: ["id", "vehicle_slug", "label", "sort"],
            order: [{ column: "vehicle_slug" }, { column: "sort" }],
          });
          out.generations = gens.map((g) => ({ value: g.id, label: `${names.get(g.vehicle_slug) ?? g.vehicle_slug} · ${g.label}` }));
        }
      })(),
    );
  }
  await Promise.all(tasks);
  return out;
}

/* ───────────── النظرة العامة ───────────── */

export interface ResourceCount {
  key: string;
  count: number;
  /** غير منشور أو معطّل (للموارد ذات حقل النشر) */
  hidden: number | null;
}

export async function loadCounts(db: Executor): Promise<ResourceCount[]> {
  return Promise.all(
    CATALOG_RESOURCES.map(async (r) => {
      const count = await db.count(asTable(r));
      let hidden: number | null = null;
      if (r.status) hidden = await db.count(asTable(r), [{ column: r.status, op: "eq", value: false }]);
      return { key: r.key, count, hidden };
    }),
  );
}

/* ───────────── سجل التعديلات ───────────── */

export interface VersionEntry {
  id: number;
  table_name: string;
  row_key: string;
  before: CatalogRow | null;
  after: CatalogRow | null;
  actor_id: string | null;
  actor_name: string | null;
  at: string;
}

async function withActors(db: Executor, rows: { id: number; table_name: string; row_key: string; before: unknown; after: unknown; actor: string | null; at: string }[]): Promise<VersionEntry[]> {
  const ids = [...new Set(rows.map((r) => r.actor).filter((a): a is string => !!a))];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    try {
      for (const s of await db.select("staff", { columns: ["id", "display_name"], filters: [inList("id", ids)] })) names.set(s.id, s.display_name);
    } catch {
      // الاسم زينة على السجل: تعذّره لا يمنع عرضه
    }
  }
  return rows.map((r) => ({
    id: r.id,
    table_name: r.table_name,
    row_key: r.row_key,
    before: (r.before as CatalogRow | null) ?? null,
    after: (r.after as CatalogRow | null) ?? null,
    actor_id: r.actor,
    actor_name: r.actor ? (names.get(r.actor) ?? null) : null,
    at: r.at,
  }));
}

/** نسخ صف واحد، الأحدث أول */
export async function loadRowVersions(db: Executor, resource: ResourceDef, key: string, limit = 30): Promise<VersionEntry[]> {
  const rows = await db.select("content_versions", {
    filters: [eq("table_name", resource.table), eq("row_key", key)],
    order: [{ column: "id", ascending: false }],
    limit,
  });
  return withActors(db, rows);
}

/** آخر التعديلات على كل جداول الكتالوج (أو جدول واحد) */
export async function loadRecentVersions(db: Executor, opts: { table?: string; limit?: number } = {}): Promise<VersionEntry[]> {
  const tables = opts.table && CATALOG_TABLES.includes(opts.table) ? [opts.table] : CATALOG_TABLES;
  const rows = await db.select("content_versions", {
    filters: [inList("table_name", tables)],
    order: [{ column: "id", ascending: false }],
    limit: opts.limit ?? 60,
  });
  return withActors(db, rows);
}

export async function loadVersion(db: Executor, id: number): Promise<VersionEntry | null> {
  const row = await db.selectOne("content_versions", { filters: [eq("id", id)] });
  return row ? (await withActors(db, [row]))[0] : null;
}

/** أعمدة الشحن لنوع القطعة (للقراءة فقط في صفحة النوع) */
export interface ShippingReadout {
  default_box: { l: number; w: number; h: number; weight_kg: number } | null;
  ship_policy: "ship" | "ground_only" | "freight" | "centre_only";
  separate_carton: boolean;
  carrier_approval_required: boolean;
  vin_exempt: boolean;
}

export function shippingReadout(row: CatalogRow): ShippingReadout {
  return {
    default_box: (row.default_box as ShippingReadout["default_box"]) ?? null,
    ship_policy: (row.ship_policy as ShippingReadout["ship_policy"]) ?? "ship",
    separate_carton: row.separate_carton === true,
    carrier_approval_required: row.carrier_approval_required === true,
    vin_exempt: row.vin_exempt === true,
  };
}
