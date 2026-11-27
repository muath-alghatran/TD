import { BODY_TYPES, VEHICLES, type BodyType, type VehicleRow } from "@/data/vehicles";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { BodyType, VehiclePriority, VehicleRow } from "@/data/vehicles";
export { BODY_TYPES };

/** كل الموديلات السبعين — لكراجي (يقبل الكل مع «أخرى») */
export const listVehicles = defineReader("listVehicles", TAGS.vehicles, (): VehicleRow[] => [...VEHICLES]);

/** المفعّلة في قطع الكهرباء ومتجر المفاتيح (أولوية A) */
export const listEnabledVehicles = defineReader("listEnabledVehicles", TAGS.vehicles, (): VehicleRow[] =>
  VEHICLES.filter((v) => v.enabled),
);

export const getVehicle = defineReader("getVehicle", TAGS.vehicles, (slug: string): VehicleRow | null =>
  VEHICLES.find((v) => v.slug === slug) ?? null,
);

/** الماركات بترتيب أول ظهور في الجدول */
export function brandsOf(vehicles: readonly Pick<VehicleRow, "brand_ar">[]): string[] {
  return [...new Set(vehicles.map((v) => v.brand_ar))];
}

export function modelsOf<T extends Pick<VehicleRow, "brand_ar">>(vehicles: readonly T[], brand: string): T[] {
  return vehicles.filter((v) => v.brand_ar === brand);
}

export function bodyName(body: BodyType): string {
  return BODY_TYPES.find((b) => b.key === body)?.name ?? body;
}
