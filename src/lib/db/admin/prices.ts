import "server-only";
/**
 * قراءات شاشات الأسعار في لوحة التحكم (برومت v3.0 §5.4) بجلسة القائد: صفوف prices ومعها ما يسمّيها من
 * الكتالوج (القطع والخدمات والأطقم والعروض والسيارات)، والتكلفة من جدولها المستقل (price_costs، RLS تقصره
 * على القائد)، وسجل التغييرات (price_history) بفاعله، وطلبات التسعير بطلباتها. القراءة عبر المنفّذ بجلسة
 * الطلب (لا تخزين: اللوحة ترى آخر قيمة)، والكتابة كلها بدوال القاعدة من src/lib/actions/admin/prices.ts.
 * الأشكال هنا كائنات بسيطة تمر من مكوّن الخادم إلى مكوّن العميل كما هي.
 */
import { deadlineSettingsFrom, type DeadlineSettingsSource } from "@/components/requests/reply-promise";
import { replyClock, type DeadlineSettings } from "@/lib/domain/deadlines";
import { marginPercent } from "@/lib/domain/pricing";
import { eq, inList, type Executor } from "../exec/types";
import type { PriceHistoryRow, PriceItemType, PriceRequestsRow, PriceScope, PricesRow, RequestsRow, SettingsRow, TowBand } from "../types";

/* ───────────── الأشكال المشتركة ───────────── */

/** خانة سعر كما تعرضها اللوحة: صف prices أو فراغه */
export interface PriceCell {
  /** معرّف صف السعر، أو null بلا صف */
  id: string | null;
  /** بالهللة، أو null = بلا سعر («السعر بعد التأكيد» عند العميل) */
  price: number | null;
  warranty_months: number | null;
  available: boolean | null;
  updated_at: string | null;
}

export const EMPTY_PRICE_CELL: PriceCell = { id: null, price: null, warranty_months: null, available: null, updated_at: null };

export interface GradeOption {
  key: string;
  name: string;
}

export interface GenerationOption {
  id: string;
  code: string | null;
  label: string;
  year_from: number | null;
  year_to: number | null;
}

/** موديل بأجياله — لمنتقي التخصيص (بحث بالشركة والموديل والجيل) */
export interface VehicleOption {
  slug: string;
  brand_ar: string;
  model_ar: string;
  brand_en: string;
  model_en: string;
  enabled: boolean;
  generations: GenerationOption[];
}

/** تخصيص سعر لجيل */
export interface OverrideRow {
  generation_id: string;
  vehicle_slug: string;
  /** «تويوتا لاندكروزر» */
  vehicle_name: string;
  /** «J200، حتى 2021» */
  generation_name: string;
  grade: string | null;
  cell: PriceCell;
}

type PriceColumns = Pick<PricesRow, "id" | "item_type" | "item_ref" | "grade" | "generation_id" | "price" | "warranty_months" | "available" | "updated_at">;

const PRICE_COLUMNS = ["id", "item_type", "item_ref", "grade", "generation_id", "price", "warranty_months", "available", "updated_at"] as const;

function cellOf(row: PriceColumns | null | undefined): PriceCell {
  if (!row) return EMPTY_PRICE_CELL;
  return { id: row.id, price: row.price, warranty_months: row.warranty_months, available: row.available, updated_at: row.updated_at };
}

/** هل في الصف قيمة تُعرض (سعر أو ضمان أو توفر)؟ الصف الممسوح كله كأنه غير موجود */
function hasValue(row: Pick<PricesRow, "price" | "warranty_months" | "available">): boolean {
  return row.price !== null || row.warranty_months !== null || row.available !== null;
}

function rowKey(itemRef: string, grade: string | null, generationId: string | null): string {
  return `${itemRef}|${grade ?? ""}|${generationId ?? ""}`;
}

async function pricesOf(db: Executor, itemType: PriceItemType, itemRefs?: readonly string[]): Promise<PriceColumns[]> {
  if (itemRefs && itemRefs.length === 0) return [];
  return db.select("prices", {
    columns: PRICE_COLUMNS,
    filters: [eq("item_type", itemType), ...(itemRefs ? [inList("item_ref", [...new Set(itemRefs)])] : [])],
    order: [{ column: "item_ref" }, { column: "grade" }, { column: "generation_id", nullsFirst: true }],
  });
}

export async function loadGrades(db: Executor): Promise<GradeOption[]> {
  const rows = await db.select("grades", { columns: ["key", "name"], order: [{ column: "sort" }, { column: "key" }] });
  return rows.map((g) => ({ key: g.key, name: g.name }));
}

/** «J200، حتى 2021» أو «حتى 2021» بلا رمز */
export function generationName(generation: Pick<GenerationOption, "code" | "label">): string {
  return generation.code ? `${generation.code}، ${generation.label}` : generation.label;
}

/** «تويوتا لاندكروزر»، وبلا تكرار الماركة إن بدأ بها اسم الموديل */
export function vehicleDisplayName(vehicle: Pick<VehicleOption, "brand_ar" | "model_ar">): string {
  const brand = vehicle.brand_ar.trim();
  const model = vehicle.model_ar.trim();
  if (!brand || !model) return brand || model;
  return model === brand || model.startsWith(`${brand} `) ? model : `${brand} ${model}`;
}

/** الموديلات التي لها أجيال مسجّلة، بترتيب الكتالوج */
export async function loadVehicleOptions(db: Executor): Promise<VehicleOption[]> {
  const [vehicles, generations] = await Promise.all([
    db.select("vehicles", { columns: ["slug", "brand_ar", "model_ar", "brand_en", "model_en", "enabled", "sort"], order: [{ column: "sort" }, { column: "slug" }] }),
    db.select("vehicle_generations", {
      columns: ["id", "vehicle_slug", "code", "label", "year_from", "year_to", "sort"],
      order: [{ column: "sort" }, { column: "id" }],
    }),
  ]);
  const byVehicle = new Map<string, GenerationOption[]>();
  for (const g of generations) {
    const list = byVehicle.get(g.vehicle_slug) ?? [];
    list.push({ id: g.id, code: g.code, label: g.label, year_from: g.year_from, year_to: g.year_to });
    byVehicle.set(g.vehicle_slug, list);
  }
  return vehicles
    .filter((v) => byVehicle.has(v.slug))
    .map((v) => ({
      slug: v.slug,
      brand_ar: v.brand_ar,
      model_ar: v.model_ar,
      brand_en: v.brand_en,
      model_en: v.model_en,
      enabled: v.enabled,
      generations: byVehicle.get(v.slug) ?? [],
    }));
}

function overridesOf(prices: readonly PriceColumns[], vehicles: readonly VehicleOption[]): OverrideRow[] {
  const generations = new Map<string, { vehicle: VehicleOption; generation: GenerationOption; order: number }>();
  let order = 0;
  for (const vehicle of vehicles) for (const generation of vehicle.generations) generations.set(generation.id, { vehicle, generation, order: order++ });
  return prices
    .filter((p) => p.generation_id !== null && hasValue(p))
    .map((p) => {
      const found = generations.get(p.generation_id as string);
      return {
        row: {
          generation_id: p.generation_id as string,
          vehicle_slug: found?.vehicle.slug ?? "",
          vehicle_name: found ? vehicleDisplayName(found.vehicle) : (p.generation_id as string),
          generation_name: found ? generationName(found.generation) : "",
          grade: p.grade,
          cell: cellOf(p),
        } satisfies OverrideRow,
        order: found?.order ?? Number.MAX_SAFE_INTEGER,
      };
    })
    .sort((a, b) => a.order - b.order || (a.row.grade ?? "").localeCompare(b.row.grade ?? ""))
    .map((x) => x.row);
}

/* ───────────── قطع الغيار ───────────── */

export interface PartGradeCell extends PriceCell {
  /** مدة جدول الضمان لفئة القطعة وهذه الجودة (تسري إن لم يُكتب ضمان في صف السعر) */
  default_warranty: number | null;
  /** عدد تخصيصات الأجيال المسعّرة لهذه القطعة والجودة */
  overrides: number;
}

export interface PartPriceRow {
  part_key: string;
  name: string;
  synonyms: string[];
  system: string | null;
  category_key: string;
  category_name: string;
  published: boolean;
  /** جودة ← خانتها */
  cells: Record<string, PartGradeCell>;
}

export interface PartsPricing {
  systems: { key: string; name: string }[];
  grades: GradeOption[];
  rows: PartPriceRow[];
}

/** كل قطعة في أنظمة المتجر × كل جودة: السعر العام والضمان والتوفر، وعدد تخصيصات الأجيال */
export async function loadPartsPricing(db: Executor): Promise<PartsPricing> {
  const [systems, categories, types, grades, rules, prices] = await Promise.all([
    db.select("part_systems", { columns: ["key", "name", "sort"], order: [{ column: "sort" }, { column: "key" }] }),
    db.select("part_categories", { columns: ["key", "system", "name", "sort"], order: [{ column: "sort" }, { column: "key" }] }),
    db.select("part_types", {
      columns: ["key", "category_key", "system", "name", "synonyms", "published", "sort"],
      order: [{ column: "sort" }, { column: "key" }],
    }),
    loadGrades(db),
    db.select("warranty_rules", { columns: ["category_key", "grade_key", "months"] }),
    pricesOf(db, "part"),
  ]);

  const general = new Map<string, PriceColumns>();
  const overrideCount = new Map<string, number>();
  for (const p of prices) {
    if (p.generation_id === null) general.set(rowKey(p.item_ref, p.grade, null), p);
    else if (p.price !== null) overrideCount.set(rowKey(p.item_ref, p.grade, null), (overrideCount.get(rowKey(p.item_ref, p.grade, null)) ?? 0) + 1);
  }
  const ruleMonths = new Map(rules.map((r) => [`${r.category_key}|${r.grade_key}`, r.months]));
  const categoryByKey = new Map(categories.map((c) => [c.key, c]));
  const systemOrder = new Map(systems.map((s, i) => [s.key, i]));
  const categoryOrder = new Map(categories.map((c, i) => [c.key, i]));

  const rows: PartPriceRow[] = types
    .filter((t) => t.system !== null || t.published)
    .map((t) => {
      const cells: Record<string, PartGradeCell> = {};
      for (const g of grades) {
        const key = rowKey(t.key, g.key, null);
        cells[g.key] = {
          ...cellOf(general.get(key)),
          default_warranty: ruleMonths.get(`${t.category_key}|${g.key}`) ?? null,
          overrides: overrideCount.get(key) ?? 0,
        };
      }
      return {
        part_key: t.key,
        name: t.name,
        synonyms: t.synonyms ?? [],
        system: t.system,
        category_key: t.category_key,
        category_name: categoryByKey.get(t.category_key)?.name ?? t.category_key,
        published: t.published,
        cells,
      };
    })
    .sort(
      (a, b) =>
        (systemOrder.get(a.system ?? "") ?? 99) - (systemOrder.get(b.system ?? "") ?? 99) ||
        (categoryOrder.get(a.category_key) ?? 99) - (categoryOrder.get(b.category_key) ?? 99),
    );

  return { systems: systems.map((s) => ({ key: s.key, name: s.name })), grades, rows };
}

/** سطر في سجل التغييرات */
export interface PriceHistoryEntry {
  id: number;
  at: string;
  field: PriceHistoryRow["field"];
  old_value: number | boolean | null;
  new_value: number | boolean | null;
  source: PriceHistoryRow["source"];
  batch_id: string | null;
  grade: string | null;
  generation_id: string | null;
  /** «تويوتا لاندكروزر J200، حتى 2021»، أو null للسعر العام */
  generation_name: string | null;
  actor_name: string | null;
  actor_role: string | null;
}

function historyValue(value: unknown): number | boolean | null {
  return typeof value === "number" || typeof value === "boolean" ? value : null;
}

/** سجل تغييرات بند (الأحدث أولاً) بأسماء الفاعلين. التكلفة تظهر للقائد وحده (RLS على الصف) */
export async function loadPriceHistory(
  db: Executor,
  itemType: PriceItemType,
  itemRef: string,
  vehicles: readonly VehicleOption[],
  limit = 200,
): Promise<PriceHistoryEntry[]> {
  const rows = await db.select("price_history", {
    filters: [eq("item_type", itemType), eq("item_ref", itemRef)],
    order: [
      { column: "at", ascending: false },
      { column: "id", ascending: false },
    ],
    limit,
  });
  if (rows.length === 0) return [];
  const actorIds = [...new Set(rows.map((r) => r.actor).filter((id): id is string => typeof id === "string"))];
  const staff = actorIds.length > 0 ? await db.select("staff", { columns: ["id", "display_name", "role"], filters: [inList("id", actorIds)] }) : [];
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const generations = new Map<string, string>();
  for (const v of vehicles) for (const g of v.generations) generations.set(g.id, `${vehicleDisplayName(v)} ${generationName(g)}`);
  return rows.map((r) => ({
    id: Number(r.id),
    at: r.at,
    field: r.field,
    old_value: historyValue(r.old_value),
    new_value: historyValue(r.new_value),
    source: r.source,
    batch_id: r.batch_id,
    grade: r.grade,
    generation_id: r.generation_id,
    generation_name: r.generation_id ? (generations.get(r.generation_id) ?? r.generation_id) : null,
    actor_name: r.actor ? (staffById.get(r.actor)?.display_name ?? null) : null,
    actor_role: r.actor ? (staffById.get(r.actor)?.role ?? null) : null,
  }));
}

export interface PartPricingDetail {
  part: { key: string; name: string; category_name: string; system_name: string | null; published: boolean };
  grades: GradeOption[];
  /** جودة ← السعر العام */
  general: Record<string, PartGradeCell>;
  overrides: OverrideRow[];
  vehicles: VehicleOption[];
  history: PriceHistoryEntry[];
}

/** صفحة القطعة: السعر العام لكل جودة، وتخصيصات الأجيال، وسجل التغييرات. null إن لم توجد القطعة */
export async function loadPartPricing(db: Executor, partKey: string): Promise<PartPricingDetail | null> {
  const type = await db.selectOne("part_types", { columns: ["key", "category_key", "system", "name", "published"], filters: [eq("key", partKey)] });
  if (!type) return null;
  const [category, system, grades, rules, prices, vehicles] = await Promise.all([
    db.selectOne("part_categories", { columns: ["key", "name"], filters: [eq("key", type.category_key)] }),
    type.system ? db.selectOne("part_systems", { columns: ["key", "name"], filters: [eq("key", type.system)] }) : Promise.resolve(null),
    loadGrades(db),
    db.select("warranty_rules", { columns: ["category_key", "grade_key", "months"], filters: [eq("category_key", type.category_key)] }),
    pricesOf(db, "part", [partKey]),
    loadVehicleOptions(db),
  ]);
  const general: Record<string, PartGradeCell> = {};
  for (const g of grades) {
    general[g.key] = {
      ...cellOf(prices.find((p) => p.grade === g.key && p.generation_id === null)),
      default_warranty: rules.find((r) => r.grade_key === g.key)?.months ?? null,
      overrides: prices.filter((p) => p.grade === g.key && p.generation_id !== null && p.price !== null).length,
    };
  }
  return {
    part: { key: type.key, name: type.name, category_name: category?.name ?? type.category_key, system_name: system?.name ?? null, published: type.published },
    grades,
    general,
    overrides: overridesOf(prices, vehicles),
    vehicles,
    history: await loadPriceHistory(db, "part", partKey, vehicles),
  };
}

/* ───────────── شغل اليد ───────────── */

/** مرجع «أخرى» في أسعار شغل اليد (مشكلة يكتبها العميل) — نفس _validate_price_key في القاعدة */
export const OTHER_LABOR_REF = "other";

export interface LaborPriceRow {
  slug: string;
  name: string;
  specialty: "alignment" | "electrical" | null;
  published: boolean;
  cell: PriceCell;
  overrides: OverrideRow[];
}

export interface LaborPricing {
  rows: LaborPriceRow[];
  vehicles: VehicleOption[];
}

/** سعر شغل اليد لكل خدمة حجز (ومعها «أخرى»)، وتخصيصات الأجيال */
export async function loadLaborPricing(db: Executor): Promise<LaborPricing> {
  const [services, prices, vehicles] = await Promise.all([
    db.select("services", { columns: ["slug", "specialty", "name", "published", "sort"], order: [{ column: "sort" }, { column: "slug" }] }),
    pricesOf(db, "labor"),
    loadVehicleOptions(db),
  ]);
  const of = (slug: string) => prices.filter((p) => p.item_ref === slug);
  const rows: LaborPriceRow[] = services.map((s) => ({
    slug: s.slug,
    name: s.name,
    specialty: s.specialty,
    published: s.published,
    cell: cellOf(of(s.slug).find((p) => p.generation_id === null)),
    overrides: overridesOf(of(s.slug), vehicles),
  }));
  rows.push({
    slug: OTHER_LABOR_REF,
    name: "أخرى (مشكلة يكتبها العميل)",
    specialty: null,
    published: true,
    cell: cellOf(of(OTHER_LABOR_REF).find((p) => p.generation_id === null)),
    overrides: overridesOf(of(OTHER_LABOR_REF), vehicles),
  });
  return { rows, vehicles };
}

/* ───────────── المفاتيح والتصفية ───────────── */

export interface KeySetPriceRow {
  id: string;
  name: string;
  key_type: "smart" | "remote";
  generation_id: string;
  vehicle_name: string;
  /** للبحث بالاسم الإنجليزي */
  vehicle_name_en: string;
  generation_name: string;
  published: boolean;
  cell: PriceCell;
}

export interface TasfiyaPriceRow {
  slug: string;
  title: string;
  vehicle_name: string;
  year_from: number;
  year_to: number;
  published: boolean;
  /** جودة ← خانتها */
  cells: Record<string, PriceCell>;
}

export interface KeysTasfiyaPricing {
  grades: GradeOption[];
  keySets: KeySetPriceRow[];
  offers: TasfiyaPriceRow[];
}

/** سعر كل طقم مفاتيح (الطقم لجيله أصلاً، فسعره عام)، وكل عرض تصفية × جودة */
export async function loadKeysTasfiyaPricing(db: Executor): Promise<KeysTasfiyaPricing> {
  const [keySets, offers, grades, keyPrices, offerPrices, vehicles, allVehicles] = await Promise.all([
    db.select("key_sets", { columns: ["id", "generation_id", "key_type", "name", "published", "sort"], order: [{ column: "sort" }, { column: "id" }] }),
    db.select("tasfiya_offers", { columns: ["slug", "title", "vehicle_slug", "year_from", "year_to", "published", "sort"], order: [{ column: "sort" }, { column: "slug" }] }),
    loadGrades(db),
    pricesOf(db, "key_set"),
    pricesOf(db, "tasfiya"),
    loadVehicleOptions(db),
    db.select("vehicles", { columns: ["slug", "brand_ar", "model_ar"] }),
  ]);
  const generations = new Map<string, { vehicle: VehicleOption; generation: GenerationOption; order: number }>();
  let order = 0;
  for (const vehicle of vehicles) for (const generation of vehicle.generations) generations.set(generation.id, { vehicle, generation, order: order++ });
  const keyGeneral = new Map(keyPrices.filter((p) => p.generation_id === null).map((p) => [p.item_ref, p]));
  const vehicleNames = new Map(allVehicles.map((v) => [v.slug, vehicleDisplayName(v)]));

  return {
    grades,
    keySets: keySets
      .map((k) => {
        const found = generations.get(k.generation_id);
        return {
          row: {
            id: k.id,
            name: k.name,
            key_type: k.key_type,
            generation_id: k.generation_id,
            vehicle_name: found ? vehicleDisplayName(found.vehicle) : k.generation_id,
            vehicle_name_en: found ? `${found.vehicle.brand_en} ${found.vehicle.model_en}` : "",
            generation_name: found ? generationName(found.generation) : "",
            published: k.published,
            cell: cellOf(keyGeneral.get(k.id)),
          } satisfies KeySetPriceRow,
          order: found?.order ?? Number.MAX_SAFE_INTEGER,
        };
      })
      .sort((a, b) => a.order - b.order || a.row.key_type.localeCompare(b.row.key_type))
      .map((x) => x.row),
    offers: offers.map((o) => ({
      slug: o.slug,
      title: o.title,
      vehicle_name: vehicleNames.get(o.vehicle_slug) ?? o.vehicle_slug,
      year_from: o.year_from,
      year_to: o.year_to,
      published: o.published,
      cells: Object.fromEntries(grades.map((g) => [g.key, cellOf(offerPrices.find((p) => p.item_ref === o.slug && p.grade === g.key && p.generation_id === null))])),
    })),
  };
}

/* ───────────── الإعدادات التي تقرؤها شاشات الأسعار ───────────── */

async function settingValue<T>(db: Executor, key: string, fallback: T): Promise<T> {
  const row: Pick<SettingsRow, "value"> | null = await db.selectOne("settings", { columns: ["key", "value"], filters: [eq("key", key)] });
  return row && row.value !== null && row.value !== undefined ? (row.value as unknown as T) : fallback;
}

/* ───────────── السطحة ───────────── */

export interface TowBandRow extends TowBand {
  cell: PriceCell;
}

export interface TowPricing {
  bands: TowBandRow[];
  /** نطاق السطحة ونصها يحررهما قسم المحتوى (site.tow_scope) */
  city: string;
}

function isTowBand(value: unknown): value is TowBand {
  if (!value || typeof value !== "object") return false;
  const b = value as Record<string, unknown>;
  return (
    typeof b.key === "string" &&
    typeof b.label === "string" &&
    (b.scope === "inside" || b.scope === "outside") &&
    typeof b.km_from === "number" &&
    (b.km_to === null || typeof b.km_to === "number")
  );
}

/** شرائح السطحة من الإعداد tow_bands (فارغة في البداية) وسعر كل شريحة */
export async function loadTowPricing(db: Executor): Promise<TowPricing> {
  const [raw, prices, center] = await Promise.all([
    settingValue<unknown>(db, "tow_bands", []),
    pricesOf(db, "tow"),
    settingValue<{ city?: string } | null>(db, "center", null),
  ]);
  const bands = (Array.isArray(raw) ? raw : []).filter(isTowBand);
  const general = new Map(prices.filter((p) => p.generation_id === null).map((p) => [p.item_ref, p]));
  return {
    bands: bands
      .map((b) => ({ key: b.key, label: b.label, scope: b.scope, km_from: b.km_from, km_to: b.km_to, cell: cellOf(general.get(b.key)) }))
      .sort((a, b) => (a.scope === b.scope ? a.km_from - b.km_from : a.scope === "inside" ? -1 : 1)),
    city: center?.city?.trim() || "حائل",
  };
}

/* ───────────── طلبات التسعير ───────────── */

export interface PriceRequestView {
  id: string;
  created_at: string;
  item_type: PriceRequestsRow["item_type"];
  item_ref: string | null;
  /** اسم البند كما في الطلب: «دينمو»، «طقم مفاتيح بصمة»، أو «رسوم الشحن» */
  label: string;
  grade: string | null;
  grade_name: string | null;
  quantity: number;
  generation_id: string | null;
  /** «تويوتا لاندكروزر 2018» كما كتبها الطلب */
  vehicle_label: string;
  /** لمن يُحفظ السعر: ما تقبله price_request_resolve لهذا البند، وأولها المقترح */
  scopes: PriceScope[];
  request: {
    id: string;
    code: string;
    kind: RequestsRow["kind"];
    stage: RequestsRow["stage"];
    customer_name: string;
  };
  /** موعد الرد (وعد 12 ساعة بالدوام)، أو null والعدّاد متوقف أو الطلب تجاوز الاعتماد */
  due: string | null;
  paused: boolean;
  /** الباقي بالمللي ثانية لحظة القراءة (ثابت عند الإيقاف)، أو null بلا وعد رد */
  remaining_ms: number | null;
}

/**
 * لمن يُحفظ السعر (نفس قواعد price_request_resolve): رسوم الشحن والبند بلا مرجع لهذا الطلب فقط؛ والقطعة
 * وشغل اليد «لهذه السيارة» (إن عُرف جيلها) أو «عام»؛ والطقم والتصفية وشريحة السطحة سعرها عام أصلاً (الطقم
 * لجيله، والعرض لموديله). و«لهذا الطلب فقط» متاح دائماً.
 */
export function scopesFor(pr: Pick<PriceRequestsRow, "item_type" | "item_ref" | "generation_id">): PriceScope[] {
  if (pr.item_type === "shipping" || !pr.item_ref) return ["request"];
  if (pr.item_type === "labor" && pr.item_ref === OTHER_LABOR_REF) return ["request", "general"];
  if (pr.item_type === "part" || pr.item_type === "labor") return pr.generation_id ? ["generation", "general", "request"] : ["general", "request"];
  return ["general", "request"];
}

const REPLY_STAGES: readonly RequestsRow["stage"][] = ["requested", "awaiting_data"];

/**
 * طلبات التسعير المفتوحة مرتبة بالوقت الباقي لوعد 12 ساعة (الأقرب للانتهاء أولاً، ثم المتوقف بانتظار
 * العميل، ثم ما تجاوز الاعتماد كبنود أُضيفت بعد الفحص). الحساب من replyClock نفسها (src/lib/domain).
 */
export async function loadPriceRequests(db: Executor, settings: DeadlineSettingsSource, now: number = Date.now()): Promise<PriceRequestView[]> {
  const open = await db.select("price_requests", { filters: [eq("status", "open")], order: [{ column: "created_at" }] });
  if (open.length === 0) return [];
  const requestIds = [...new Set(open.map((r) => r.request_id))];
  const itemIds = open.map((r) => r.request_item_id).filter((id): id is string => typeof id === "string");
  const [requests, items, grades] = await Promise.all([
    db.select("requests", {
      columns: ["id", "code", "kind", "stage", "customer_name", "vehicle_label", "submitted_at", "paused_ms", "awaiting_since", "city_id"],
      filters: [inList("id", requestIds)],
    }),
    itemIds.length > 0
      ? db.select("request_items", { columns: ["id", "label", "grade", "quantity", "vehicle"], filters: [inList("id", itemIds)] })
      : Promise.resolve([]),
    loadGrades(db),
  ]);
  const requestById = new Map(requests.map((r) => [r.id, r]));
  const itemById = new Map(items.map((i) => [i.id, i]));
  const gradeName = new Map(grades.map((g) => [g.key, g.name]));
  const deadline: DeadlineSettings = deadlineSettingsFrom(settings);

  const views: PriceRequestView[] = [];
  for (const pr of open) {
    const request = requestById.get(pr.request_id);
    if (!request || request.stage === "cancelled") continue;
    const item = pr.request_item_id ? itemById.get(pr.request_item_id) : undefined;
    let due: string | null = null;
    let paused = false;
    let remaining: number | null = null;
    if (REPLY_STAGES.includes(request.stage)) {
      const clock = replyClock(
        { submitted_at: request.submitted_at, paused_ms: Number(request.paused_ms ?? 0), awaiting_since: request.awaiting_since },
        now,
        deadline,
      );
      due = clock.due ? clock.due.toISOString() : null;
      paused = clock.paused;
      remaining = clock.due ? clock.due.getTime() - now : clock.remaining_ms;
    }
    views.push({
      id: pr.id,
      created_at: pr.created_at,
      item_type: pr.item_type,
      item_ref: pr.item_ref,
      label: pr.item_type === "shipping" ? "رسوم الشحن" : (item?.label ?? pr.item_ref ?? ""),
      grade: pr.grade,
      grade_name: pr.grade ? (gradeName.get(pr.grade) ?? pr.grade) : null,
      quantity: item?.quantity ?? 1,
      generation_id: pr.generation_id,
      vehicle_label: item?.vehicle?.label || request.vehicle_label || "",
      scopes: scopesFor(pr),
      request: { id: request.id, code: request.code, kind: request.kind, stage: request.stage, customer_name: request.customer_name },
      due,
      paused,
      remaining_ms: remaining,
    });
  }
  // الجاري بموعده (الأقرب أولاً والمتأخر قبله)، ثم المتوقف، ثم بلا وعد رد — وداخل كل مجموعة الأقدم أولاً
  const rank = (v: PriceRequestView) => (v.due ? 0 : v.paused ? 1 : 2);
  return views.sort(
    (a, b) => rank(a) - rank(b) || (a.remaining_ms ?? 0) - (b.remaining_ms ?? 0) || Date.parse(a.created_at) - Date.parse(b.created_at),
  );
}

/** عدد طلبات التسعير المفتوحة (لشارة التبويب) */
export async function countOpenPriceRequests(db: Executor): Promise<number> {
  return db.count("price_requests", [eq("status", "open")]);
}

/** نسخة نصية لطلبات التسعير المفتوحة: أي اختلاف = تغيير (للتحديث الحي) */
export async function priceRequestsVersionOf(db: Executor): Promise<string> {
  const open = await db.select("price_requests", { columns: ["id", "created_at"], filters: [eq("status", "open")], order: [{ column: "created_at", ascending: false }] });
  return `${open.length}:${open[0]?.id ?? ""}`;
}

/* ───────────── التكلفة والهامش ───────────── */

export interface MarginRow {
  price_id: string;
  item_type: PriceItemType;
  item_ref: string;
  /** اسم البند: «دينمو»، «ميزان أذرعة بالكمبيوتر»، «طقم مفاتيح بصمة» … */
  name: string;
  /** سطر يميّزه: الفئة، أو السيارة والجيل للطقم */
  context: string;
  grade: string | null;
  grade_name: string | null;
  generation_id: string | null;
  /** «تويوتا لاندكروزر J200، حتى 2021» لتخصيص الجيل، أو null للسعر العام */
  generation_name: string | null;
  price: number | null;
  cost: number | null;
  cost_updated_at: string | null;
  /** (السعر − التكلفة) ÷ السعر × 100، أو null بلا سعر أو تكلفة */
  margin_percent: number | null;
}

export interface MarginReport {
  rows: MarginRow[];
  /** حد تنبيه الهامش للمشرف (الإعداد margin_alert_percent)، أو null بلا تنبيه */
  threshold: number | null;
}

/**
 * تقرير الهامش: كل صف له سعر (عام أو مخصص) ومعه تكلفته من price_costs — للقائد وحده (RLS: المشرف لا يرى
 * من price_costs صفاً). الهامش بـ marginPercent نفسها (src/lib/domain/pricing.ts).
 */
export async function loadMarginReport(db: Executor): Promise<MarginReport> {
  const [prices, costs, types, categories, services, keySets, offers, grades, vehicles, threshold, towBands] = await Promise.all([
    db.select("prices", { columns: PRICE_COLUMNS, order: [{ column: "item_type" }, { column: "item_ref" }, { column: "grade" }, { column: "generation_id", nullsFirst: true }] }),
    db.select("price_costs", { columns: ["price_id", "cost", "updated_at"] }),
    db.select("part_types", { columns: ["key", "name", "category_key"] }),
    db.select("part_categories", { columns: ["key", "name"] }),
    db.select("services", { columns: ["slug", "name"] }),
    db.select("key_sets", { columns: ["id", "name", "generation_id"] }),
    db.select("tasfiya_offers", { columns: ["slug", "title", "year_from", "year_to"] }),
    loadGrades(db),
    loadVehicleOptions(db),
    settingValue<number | null>(db, "margin_alert_percent", null),
    settingValue<unknown>(db, "tow_bands", []),
  ]);
  const costByPrice = new Map(costs.map((c) => [c.price_id, c]));
  const typeByKey = new Map(types.map((t) => [t.key, t]));
  const categoryName = new Map(categories.map((c) => [c.key, c.name]));
  const serviceName = new Map(services.map((s) => [s.slug, s.name]));
  const keySetById = new Map(keySets.map((k) => [k.id, k]));
  const offerBySlug = new Map(offers.map((o) => [o.slug, o]));
  const gradeName = new Map(grades.map((g) => [g.key, g.name]));
  const bandLabel = new Map((Array.isArray(towBands) ? towBands : []).filter(isTowBand).map((b) => [b.key, b.label]));
  const generations = new Map<string, string>();
  for (const v of vehicles) for (const g of v.generations) generations.set(g.id, `${vehicleDisplayName(v)} ${generationName(g)}`);

  const TYPE_CONTEXT: Record<PriceItemType, string> = { part: "قطعة", labor: "شغل اليد", key_set: "طقم مفاتيح", tasfiya: "عرض تصفية", tow: "السطحة" };

  const rows: MarginRow[] = [];
  for (const p of prices) {
    const cost = costByPrice.get(p.id) ?? null;
    if (p.price === null && !cost) continue;
    let name = p.item_ref;
    let context = TYPE_CONTEXT[p.item_type];
    if (p.item_type === "part") {
      const type = typeByKey.get(p.item_ref);
      name = type?.name ?? p.item_ref;
      context = type ? (categoryName.get(type.category_key) ?? context) : context;
    } else if (p.item_type === "labor") {
      name = p.item_ref === OTHER_LABOR_REF ? "أخرى (مشكلة يكتبها العميل)" : (serviceName.get(p.item_ref) ?? p.item_ref);
    } else if (p.item_type === "key_set") {
      const set = keySetById.get(p.item_ref);
      name = set?.name ?? p.item_ref;
      context = set ? (generations.get(set.generation_id) ?? context) : context;
    } else if (p.item_type === "tasfiya") {
      const offer = offerBySlug.get(p.item_ref);
      name = offer?.title ?? p.item_ref;
      context = offer ? `${TYPE_CONTEXT.tasfiya} ${offer.year_from}-${offer.year_to}` : context;
    } else if (p.item_type === "tow") {
      name = bandLabel.get(p.item_ref) ?? p.item_ref;
    }
    rows.push({
      price_id: p.id,
      item_type: p.item_type,
      item_ref: p.item_ref,
      name,
      context,
      grade: p.grade,
      grade_name: p.grade ? (gradeName.get(p.grade) ?? p.grade) : null,
      generation_id: p.generation_id,
      generation_name: p.generation_id ? (generations.get(p.generation_id) ?? p.generation_id) : null,
      price: p.price,
      cost: cost?.cost ?? null,
      cost_updated_at: cost?.updated_at ?? null,
      margin_percent: marginPercent(p.price, cost?.cost ?? null),
    });
  }
  return { rows, threshold: typeof threshold === "number" ? threshold : null };
}

/* ───────────── الضمان ───────────── */

export interface WarrantyRow {
  category_key: string;
  category_name: string;
  system_name: string | null;
  published: boolean;
  /** جودة ← المدة بالأشهر، أو null = غير محددة */
  months: Record<string, number | null>;
}

export interface WarrantyTable {
  grades: GradeOption[];
  rows: WarrantyRow[];
}

/** مدد الضمان: فئة القطعة × الجودة (warranty_rules) لفئات أنظمة المتجر */
export async function loadWarrantyTable(db: Executor): Promise<WarrantyTable> {
  const [categories, systems, grades, rules] = await Promise.all([
    db.select("part_categories", { columns: ["key", "system", "name", "published", "sort"], order: [{ column: "sort" }, { column: "key" }] }),
    db.select("part_systems", { columns: ["key", "name", "sort"], order: [{ column: "sort" }, { column: "key" }] }),
    loadGrades(db),
    db.select("warranty_rules", { columns: ["category_key", "grade_key", "months"] }),
  ]);
  const systemName = new Map(systems.map((s) => [s.key, s.name]));
  const systemOrder = new Map(systems.map((s, i) => [s.key, i]));
  const months = new Map(rules.map((r) => [`${r.category_key}|${r.grade_key}`, r.months]));
  const withRule = new Set(rules.map((r) => r.category_key));
  return {
    grades,
    rows: categories
      .filter((c) => c.system !== null || c.published || withRule.has(c.key))
      .map((c, index) => ({ c, index }))
      .sort((a, b) => (systemOrder.get(a.c.system ?? "") ?? 99) - (systemOrder.get(b.c.system ?? "") ?? 99) || a.index - b.index)
      .map(({ c }) => ({
        category_key: c.key,
        category_name: c.name,
        system_name: c.system ? (systemName.get(c.system) ?? null) : null,
        published: c.published,
        months: Object.fromEntries(grades.map((g) => [g.key, months.get(`${c.key}|${g.key}`) ?? null])),
      })),
  };
}
