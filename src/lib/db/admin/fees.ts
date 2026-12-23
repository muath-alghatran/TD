import "server-only";
/**
 * قراءات صفحة رسوم الشحن في لوحة التحكم (برومت v3.0 §5.4 «الشحن»، والملحق أ 4 و16، والملحق ب 4 و13) بجلسة
 * القائد: مناطق الرسوم وشرائح وزنها (مساراها parcel وfreight)، والكرتون الافتراضي وأعلام الشحن لكل نوع
 * قطعة، ومدن كل منطقة للقراءة، والإعدادات التي تقرؤها الحاسبة (للقراءة، وتعديلها من /admin/settings).
 * الكتابة من src/lib/actions/admin/fees.ts مباشرة على الجداول بسياسات RLS (صلاحية fees، وأعمدة الشحن
 * في part_types للقائد وحده بمحفّز part_types_guard).
 */
import type { DefaultBox, ShipPolicy } from "@/lib/domain/shipping";
import { type Executor, inList } from "../exec/types";

export interface RateView {
  id: string;
  lane: "parcel" | "freight";
  /** الحد الأعلى للشريحة بالكيلو */
  max_weight_kg: number;
  /** بالهللة */
  fee: number;
  effective_from: string | null;
}

export interface ZoneCity {
  id: string;
  name_ar: string;
  active: boolean;
}

export interface ZoneView {
  id: string;
  name: string;
  sort: number;
  parcel: RateView[];
  freight: RateView[];
  cities: ZoneCity[];
}

export interface PartShipView {
  key: string;
  name: string;
  category_name: string;
  system_name: string | null;
  published: boolean;
  default_box: DefaultBox | null;
  ship_policy: ShipPolicy;
  separate_carton: boolean;
  carrier_approval_required: boolean;
}

export interface FeeSettings {
  city_delivery_enabled: boolean;
  volumetric_divisor: number;
  weight_rounding_kg: number;
  max_parcel_kg: number;
  /** بالهللة، أو null = مطفأ */
  free_shipping_threshold: number | null;
  vin_required_for_delivery: boolean;
}

export interface CityOption {
  id: string;
  name_ar: string;
  active: boolean;
  fee_zone_id: string | null;
}

export interface FeesPageData {
  zones: ZoneView[];
  /** مدن بلا منطقة */
  unzoned: ZoneCity[];
  cities: CityOption[];
  parts: PartShipView[];
  settings: FeeSettings;
}

export const DEFAULT_FEE_SETTINGS: FeeSettings = {
  city_delivery_enabled: false,
  volumetric_divisor: 5000,
  weight_rounding_kg: 1,
  max_parcel_kg: 30,
  free_shipping_threshold: null,
  vin_required_for_delivery: true,
};

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export async function loadFeeSettings(db: Executor): Promise<FeeSettings> {
  const keys = ["city_delivery_enabled", "volumetric_divisor", "weight_rounding_kg", "max_parcel_kg", "free_shipping_threshold", "vin_required_for_delivery"];
  const rows = await db.select("settings", { columns: ["key", "value"], filters: [inList("key", keys)] });
  const by = new Map(rows.map((r) => [r.key, r.value]));
  const d = DEFAULT_FEE_SETTINGS;
  return {
    city_delivery_enabled: typeof by.get("city_delivery_enabled") === "boolean" ? (by.get("city_delivery_enabled") as boolean) : d.city_delivery_enabled,
    volumetric_divisor: num(by.get("volumetric_divisor")) ?? d.volumetric_divisor,
    weight_rounding_kg: num(by.get("weight_rounding_kg")) ?? d.weight_rounding_kg,
    max_parcel_kg: num(by.get("max_parcel_kg")) ?? d.max_parcel_kg,
    free_shipping_threshold: num(by.get("free_shipping_threshold")),
    vin_required_for_delivery: typeof by.get("vin_required_for_delivery") === "boolean" ? (by.get("vin_required_for_delivery") as boolean) : d.vin_required_for_delivery,
  };
}

export async function loadFeesPage(db: Executor): Promise<FeesPageData> {
  const [zones, rates, cities, types, categories, systems, settings] = await Promise.all([
    db.select("fee_zones", { order: [{ column: "sort" }, { column: "id" }] }),
    db.select("shipping_rates", { order: [{ column: "max_weight_kg" }] }),
    db.select("cities", { columns: ["id", "name_ar", "active", "fee_zone_id", "sort"], order: [{ column: "sort" }, { column: "id" }] }),
    db.select("part_types", {
      columns: ["key", "name", "category_key", "system", "published", "sort", "default_box", "ship_policy", "separate_carton", "carrier_approval_required"],
      order: [{ column: "sort" }, { column: "key" }],
    }),
    db.select("part_categories", { columns: ["key", "name"] }),
    db.select("part_systems", { columns: ["key", "name"] }),
    loadFeeSettings(db),
  ]);
  const toRate = (r: (typeof rates)[number]): RateView => ({
    id: r.id,
    lane: r.lane,
    max_weight_kg: Number(r.max_weight_kg),
    fee: r.fee,
    effective_from: r.effective_from,
  });
  const zoneViews: ZoneView[] = zones.map((z) => {
    const own = rates.filter((r) => r.fee_zone_id === z.id).map(toRate);
    return {
      id: z.id,
      name: z.name,
      sort: z.sort,
      parcel: own.filter((r) => r.lane === "parcel").sort((a, b) => a.max_weight_kg - b.max_weight_kg),
      freight: own.filter((r) => r.lane === "freight").sort((a, b) => a.max_weight_kg - b.max_weight_kg),
      cities: cities.filter((c) => c.fee_zone_id === z.id).map((c) => ({ id: c.id, name_ar: c.name_ar, active: c.active })),
    };
  });
  const categoryName = new Map(categories.map((c) => [c.key, c.name]));
  const systemName = new Map(systems.map((s) => [s.key, s.name]));
  return {
    zones: zoneViews,
    unzoned: cities.filter((c) => c.fee_zone_id === null).map((c) => ({ id: c.id, name_ar: c.name_ar, active: c.active })),
    cities: cities.map((c) => ({ id: c.id, name_ar: c.name_ar, active: c.active, fee_zone_id: c.fee_zone_id })),
    parts: types
      .filter((t) => t.system !== null || t.published)
      .map((t) => ({
        key: t.key,
        name: t.name,
        category_name: categoryName.get(t.category_key) ?? t.category_key,
        system_name: t.system ? (systemName.get(t.system) ?? t.system) : null,
        published: t.published,
        default_box: t.default_box,
        ship_policy: t.ship_policy,
        separate_carton: t.separate_carton,
        carrier_approval_required: t.carrier_approval_required,
      })),
    settings,
  };
}
