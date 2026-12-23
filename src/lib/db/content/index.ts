import "server-only";
/**
 * قراءة جداول المحتوى والإعدادات العامة (الخطة §8): عبر publicExecutor بوسم كل جدول، فتُخزَّن في Supabase
 * (fetch موسوم) حتى revalidateTag أو 60 ثانية. والقاعدة المحلية داخل خادم Next تُخزَّن بالوسوم نفسها
 * (unstable_cache)، فتعديل اللوحة يحدّث الصفحات الثابتة محلياً كما في Supabase.
 * - وقت البناء (NEXT_PHASE=phase-production-build) بلا Supabase: البذرة من src/data مباشرة، فلا يقوم PGlite،
 *   إلا مع LOCAL_DB_AT_BUILD=1 (بناء الاختبار المحلي ببيانات الاختبار).
 * - في Supabase أي خطأ (قاعدة غير مرحّلة، أو شبكة) يرجع للبذرة مع تحذير واحد لكل جدول، فلا تفشل صفحة
 *   ولا بناء. في المحلي الخطأ يرمى كما هو (عيب يُصلح لا يُخفى).
 * الصفوف بأعمدة القاعدة، والتحويل إلى أشكال src/data في src/lib/data.
 */
import { unstable_cache } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { dbDriver, isBuildPhase } from "../driver";
import { publicExecutor, sessionExecutor } from "../exec";
import type { SelectSpec } from "../exec/types";
import { toDbError } from "../errors";
import { INITIAL_SETTINGS } from "../sql/seed-defaults";
import type { SettingValues, Tables } from "../types";
import { seedRows } from "./seed";
import { applySpec } from "./spec";
import { CONTENT_TABLE_TAGS, type ContentTable } from "./tables";

export { CONTENT_TABLES, CONTENT_TABLE_TAGS, contentTagsFor, isContentTable, type ContentTable } from "./tables";
export { applySpec } from "./spec";
export { SEED_UPDATED_AT, seedRows } from "./seed";

export type ContentSource = "seed" | "db";

/** من أين تُقرأ جداول المحتوى الآن */
export function contentSource(): ContentSource {
  return isBuildPhase() && dbDriver() === "local" && process.env.LOCAL_DB_AT_BUILD !== "1" ? "seed" : "db";
}

/** مدة تخزين قراءة المحتوى المحلية (مثل fetch الموسوم في Supabase) */
const LOCAL_REVALIDATE_SECONDS = 60;

/** تخزين قراءة القاعدة المحلية بوسومها داخل خادم Next فقط (لا في الاختبارات ولا السكربتات) */
function cachedLocal<T>(key: string, tags: readonly string[], read: () => Promise<T>): Promise<T> {
  if (dbDriver() !== "local" || process.env.NEXT_RUNTIME !== "nodejs") return read();
  return unstable_cache(read, ["td-content", key], { tags: [...tags], revalidate: LOCAL_REVALIDATE_SECONDS })();
}

const warned = new Set<string>();

function warnFallback(table: string, error: unknown): void {
  if (warned.has(table)) return;
  warned.add(table);
  const message = error instanceof Error ? error.message : String(error);
  console.warn(`المحتوى: تعذّرت قراءة ${table} من Supabase (${message})، فقُرئت البذرة من src/data`);
}

/**
 * قراءة من القاعدة برجوع للبذرة: البذرة مباشرة وقت البناء بلا Supabase، وعند خطأ Supabase بتحذير. في
 * المحلي الخطأ يُرمى. لقراءات المحتوى العام ودوال الرمز العامة (token_document) في src/lib/data.
 */
export async function readWithSeedFallback<T>(label: string, read: () => Promise<T>, seed: () => T): Promise<T> {
  if (contentSource() === "seed") return seed();
  try {
    return await read();
  } catch (error) {
    unstable_rethrow(error);
    if (dbDriver() !== "supabase") throw error;
    warnFallback(label, error);
    return seed();
  }
}

/** صفوف جدول محتوى بمواصفة (أعمدة ومرشحات وترتيب) — من القاعدة، أو البذرة حيث يلزم */
export function readTable<N extends ContentTable>(table: N, spec: SelectSpec<Tables[N]> = {}): Promise<Tables[N][]> {
  const tags = CONTENT_TABLE_TAGS[table];
  return cachedLocal(`${table}:${JSON.stringify(spec)}`, tags, () =>
    readWithSeedFallback(
      table,
      () => publicExecutor(tags).select(table, spec),
      () => applySpec(seedRows(table), spec),
    ),
  );
}

/**
 * جدول للموظفين (RLS) بجلسة الطلب الحالي، ومن لا يرى منه شيئاً (زائر، أو الصفحة بلا جلسة) يأخذ البذرة —
 * للوحة التجريبية الحالية بلا دخول حتى تُبنى اللوحة بدخولها. الكوكيز تجعل الصفحة ديناميكية.
 */
export async function readStaffTable<N extends ContentTable>(table: N, spec: SelectSpec<Tables[N]> = {}): Promise<Tables[N][]> {
  if (contentSource() === "seed") return applySpec(seedRows(table), spec);
  try {
    const rows = await (await sessionExecutor()).select(table, spec);
    return rows.length > 0 ? rows : applySpec(seedRows(table), spec);
  } catch (error) {
    unstable_rethrow(error);
    // الزائر لا صلاحية له على الجدول أصلاً (42501): كمن لا يرى منه شيئاً
    if (toDbError(error).code === "42501") return applySpec(seedRows(table), spec);
    if (dbDriver() !== "supabase") throw error;
    warnFallback(table, error);
    return applySpec(seedRows(table), spec);
  }
}

/** الإعدادات التي يقرؤها الموقع بلا دخول (is_public) */
export type PublicSettingKey =
  | "center"
  | "hours"
  | "holidays"
  | "seasons"
  | "slot_capacity"
  | "outside_hours_offset_hours"
  | "reply_window_hours"
  | "payment_window_hours"
  | "show_prices"
  | "city_delivery_enabled"
  | "vin_required_for_delivery"
  | "local_delivery_enabled"
  | "vat"
  | "free_shipping_threshold"
  | "return_days"
  | "damage_report_hours"
  | "volumetric_divisor"
  | "weight_rounding_kg"
  | "max_parcel_kg"
  | "istimara_retention_days"
  | "tow_bands"
  | "cutoff_prep_hours"
  | "promise"
  | "trial_mode";

export type PublicSettings = Pick<SettingValues, PublicSettingKey>;

/** القيم الأولى للإعدادات العامة (البذرة) — والمفتاح الناقص في القاعدة يأخذ قيمته منها */
export const PUBLIC_SETTING_DEFAULTS: PublicSettings = Object.fromEntries(
  INITIAL_SETTINGS.filter((s) => s.is_public).map((s) => [s.key, s.value]),
) as unknown as PublicSettings;

/** الإعدادات العامة كائناً واحداً: قيم القاعدة فوق القيم الأولى */
export async function readPublicSettings(): Promise<PublicSettings> {
  const rows = await readTable("settings", { columns: ["key", "value"], filters: [{ column: "is_public", op: "eq", value: true }] });
  const values: Record<string, unknown> = structuredClone(PUBLIC_SETTING_DEFAULTS) as unknown as Record<string, unknown>;
  for (const row of rows) if (row.key in values) values[row.key] = row.value;
  return values as unknown as PublicSettings;
}
