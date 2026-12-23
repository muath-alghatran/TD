import "server-only";
import { readTable } from "@/lib/db/content";
import { eq } from "@/lib/db/exec/types";
import type { CitiesRow, CityLanesRow, FeeZonesRow, OriginsRow, ShippingRatesRow } from "@/lib/db/types";
import { defineReader } from "./define";
import { TAGS } from "./tags";

/** مدينة كما يراها الموقع (بلا ثقة ولا معامل داخلي) */
export type PublicCity = Pick<CitiesRow, "id" | "name_ar" | "name_en" | "region" | "kind" | "is_remote" | "fee_zone_id" | "carrier_codes" | "delivery_method" | "active" | "sort">;

const CITY_COLUMNS = ["id", "name_ar", "name_en", "region", "kind", "is_remote", "fee_zone_id", "carrier_codes", "delivery_method", "active", "sort"] as const;

/** مدن التوصيل بترتيبها — المفعّلة فقط، أو كلها للقائمة الكاملة (all) */
export const listCities = defineReader("listCities", TAGS.shipping, async (options: { all?: boolean } = {}): Promise<PublicCity[]> =>
  (await readTable("cities", {
    columns: CITY_COLUMNS,
    filters: options.all ? [] : [eq("active", true)],
    order: [{ column: "sort" }, { column: "id" }],
  })) as PublicCity[],
);

export interface ShippingTables {
  origins: Pick<OriginsRow, "id" | "name" | "city" | "sort">[];
  zones: Pick<FeeZonesRow, "id" | "name" | "sort">[];
  rates: Pick<ShippingRatesRow, "fee_zone_id" | "lane" | "max_weight_kg" | "fee" | "effective_from">[];
  cities: PublicCity[];
  lanes: Pick<CityLanesRow, "city_id" | "origin_id" | "ship_days_min" | "ship_days_max">[];
}

/** جداول رسوم الشحن والوعد التي يقرؤها الموقع: المصدران والمناطق وشرائح الوزن والمدن ومدد الشحن */
export const getShippingTables = defineReader("getShippingTables", TAGS.shipping, async (): Promise<ShippingTables> => {
  const [origins, zones, rates, cities, lanes] = await Promise.all([
    readTable("origins", { columns: ["id", "name", "city", "sort"], order: [{ column: "sort" }, { column: "id" }] }),
    readTable("fee_zones", { columns: ["id", "name", "sort"], order: [{ column: "sort" }, { column: "id" }] }),
    readTable("shipping_rates", {
      columns: ["fee_zone_id", "lane", "max_weight_kg", "fee", "effective_from"],
      order: [{ column: "fee_zone_id" }, { column: "lane" }, { column: "max_weight_kg" }],
    }),
    readTable("cities", { columns: CITY_COLUMNS, order: [{ column: "sort" }, { column: "id" }] }),
    readTable("city_lanes", { columns: ["city_id", "origin_id", "ship_days_min", "ship_days_max"], order: [{ column: "city_id" }, { column: "origin_id" }] }),
  ]);
  return { origins, zones, rates, cities: cities as PublicCity[], lanes };
});
