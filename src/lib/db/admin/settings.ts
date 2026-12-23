import "server-only";
/**
 * قراءة الإعدادات وحفظها (برومت v3.0 §5.11) بجلسة القائد عبر المنفّذ. القراءة من جدول settings نفسه (لا من
 * docs/data/settings.csv) والناقص بقيمه الأولى (INITIAL_SETTINGS). الحفظ نداء واحد للمجموعة
 * (ذرّية) بدالة القاعدة settings_save (القائد وحده، وتحفظ JSON null)، ومحفز التدقيق settings_audit بالقيمة قبل وبعد، ومحفز
 * sync_site_from_settings يحدّث جدول site من بيانات المركز والدوام. الطبقة لا تتحقق من الصلاحية:
 * src/lib/actions/admin/settings.ts تفعل (requireLeader) والقاعدة تفعل مرة ثانية.
 */
import { INITIAL_SETTINGS } from "../sql/seed-defaults";
import { eq, inList, type Executor } from "../exec/types";
import type { Json, SettingKey, SettingValues, SettingsRow } from "../types";
import type { SettingsGroup } from "@/lib/validation/admin/settings";

/** مفاتيح كل مجموعة */
export const GROUP_KEYS: Readonly<Record<SettingsGroup, readonly SettingKey[]>> = {
  center: ["center"],
  hours: ["hours", "holidays"],
  seasons: ["seasons"],
  booking: ["slot_capacity", "outside_hours_offset_hours", "reply_window_hours", "payment_window_hours"],
  pricing: ["show_prices", "deposit_percent"],
  delivery: ["city_delivery_enabled", "local_delivery_enabled", "vin_required_for_delivery", "free_shipping_threshold"],
  vat: ["vat"],
  returns: ["return_days", "damage_report_hours", "stale_shipment_days", "late_credit"],
  weight: ["volumetric_divisor", "weight_rounding_kg", "max_parcel_kg", "cutoff_prep_hours"],
  agent: ["agent_hours", "agent_reply_hours"],
  alerts: ["margin_alert_percent", "quiet_hours", "istimara_retention_days"],
};

export interface SettingsSnapshot {
  values: SettingValues;
  /** آخر تعديل لكل مفتاح (ISO)، أو null للقيمة الأولى */
  updatedAt: Partial<Record<SettingKey, string>>;
  /** أنواع القطع بعلامة الإعفاء من رقم الهيكل */
  vinExempt: string[];
}

export interface VinTypeOption {
  key: string;
  name: string;
  system: string | null;
  exempt: boolean;
}

export interface SettingsData extends SettingsSnapshot {
  /** كل أنواع القطع المنشورة للاختيار المتعدد */
  partTypes: VinTypeOption[];
  systems: { key: string; name: string }[];
  feeZones: { id: string; name: string }[];
  cities: { id: string; name: string; active: boolean }[];
  carriers: { id: string; name: string; active: boolean }[];
  origins: { id: string; name: string }[];
  towBands: SettingValues["tow_bands"];
  towCity: string;
}

function defaults(): SettingValues {
  return Object.fromEntries(INITIAL_SETTINGS.map((s) => [s.key, structuredClone(s.value)])) as unknown as SettingValues;
}

export async function loadSettingValues(db: Executor, keys?: readonly SettingKey[]): Promise<{ values: SettingValues; updatedAt: Partial<Record<SettingKey, string>> }> {
  const rows = await db.select("settings", { columns: ["key", "value", "updated_at"], ...(keys ? { filters: [inList("key", keys)] } : {}) });
  const values = defaults() as unknown as Record<string, unknown>;
  const updatedAt: Partial<Record<SettingKey, string>> = {};
  for (const row of rows as Pick<SettingsRow, "key" | "value" | "updated_at">[]) {
    values[row.key] = row.value;
    updatedAt[row.key as SettingKey] = row.updated_at;
  }
  return { values: values as unknown as SettingValues, updatedAt };
}

export async function loadVinExempt(db: Executor): Promise<string[]> {
  const rows = await db.select("part_types", { columns: ["key"], filters: [eq("vin_exempt", true)], order: [{ column: "key" }] });
  return rows.map((r) => r.key);
}

export async function loadSettingsData(db: Executor): Promise<SettingsData> {
  const [{ values, updatedAt }, types, systems, zones, cities, carriers, origins, site] = await Promise.all([
    loadSettingValues(db),
    db.select("part_types", { columns: ["key", "name", "system", "published", "vin_exempt", "sort"], order: [{ column: "sort" }, { column: "key" }] }),
    db.select("part_systems", { columns: ["key", "name"], order: [{ column: "sort" }] }),
    db.select("fee_zones", { columns: ["id", "name"], order: [{ column: "sort" }] }),
    db.select("cities", { columns: ["id", "name_ar", "active"], order: [{ column: "sort" }] }),
    db.select("carriers", { columns: ["id", "name", "active"] }),
    db.select("origins", { columns: ["id", "name"], order: [{ column: "sort" }] }),
    db.selectOne("site", { columns: ["city"] }),
  ]);
  const partTypes = types.filter((t) => t.system !== null || t.published || t.vin_exempt).map((t) => ({ key: t.key, name: t.name, system: t.system, exempt: t.vin_exempt }));
  return {
    values,
    updatedAt,
    vinExempt: partTypes.filter((t) => t.exempt).map((t) => t.key),
    partTypes,
    systems,
    feeZones: zones,
    cities: cities.map((c) => ({ id: c.id, name: c.name_ar, active: c.active })),
    carriers,
    origins,
    towBands: values.tow_bands,
    towCity: site?.city ?? "حائل",
  };
}

/** صفوف المجموعة المراد كتابتها (مفتاح ← قيمة) */
export interface SettingWrite {
  key: SettingKey;
  value: Json;
}

/** دالة القاعدة settings_save: كل مفاتيح المجموعة أو لا شيء، وتحفظ JSON null كما هو */
export async function writeSettings(db: Executor, writes: readonly SettingWrite[]): Promise<string[]> {
  const values: Record<string, Json> = {};
  for (const w of writes) values[w.key] = w.value;
  return db.rpc("settings_save", { p_values: values });
}

/** يضبط علامة الإعفاء من رقم الهيكل: المفتاح في القائمة معفى، وغيره لا. يرجع الأنواع التي تغيّرت */
export async function setVinExempt(db: Executor, keys: readonly string[]): Promise<{ added: string[]; removed: string[] }> {
  const current = new Set(await loadVinExempt(db));
  const next = new Set(keys);
  const added = [...next].filter((k) => !current.has(k));
  const removed = [...current].filter((k) => !next.has(k));
  if (added.length > 0) await db.update("part_types", { vin_exempt: true }, [inList("key", added)]);
  if (removed.length > 0) await db.update("part_types", { vin_exempt: false }, [inList("key", removed)]);
  return { added, removed };
}
