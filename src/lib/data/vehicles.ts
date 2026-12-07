import { VEHICLE_GENERATIONS, type VehicleGenerationRow } from "@/data/vehicle-generations";
import { VEHICLE_IMAGES, type VehicleImageRow } from "@/data/vehicle-images";
import { BODY_TYPES, VEHICLES, type BodyType, type VehicleRow } from "@/data/vehicles";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { VehicleGenerationRow } from "@/data/vehicle-generations";
export type { VehicleImageRow } from "@/data/vehicle-images";
export type { BodyType, VehiclePriority, VehicleRow } from "@/data/vehicles";
export { BODY_TYPES };

/** كل الموديلات السبعين — لكراجي (يقبل الكل مع «أخرى») */
export const listVehicles = defineReader("listVehicles", TAGS.vehicles, (): VehicleRow[] => [...VEHICLES]);

/** المفعّلة في متجر القطع ومتجر المفاتيح ومنتقي السيارة (أولوية A) */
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

/** أجيال الموديلات المفعّلة — مسودة حتى يراجعها المالك (verified: false) */
export const listVehicleGenerations = defineReader("listVehicleGenerations", TAGS.vehicles, (): VehicleGenerationRow[] => [
  ...VEHICLE_GENERATIONS,
]);

export const getVehicleGeneration = defineReader("getVehicleGeneration", TAGS.vehicles, (id: string): VehicleGenerationRow | null =>
  VEHICLE_GENERATIONS.find((g) => g.id === id) ?? null,
);

/**
 * ما يقرأ منه منتقي السيارة الموحد في كل الصفحات: قائمة ماركات وموديلات واحدة (السبعون كلها)
 * وأجيال المفعّل منها. الموديل بلا أجيال مسجلة يطلب السنة.
 */
export const getVehicleCatalog = defineReader(
  "getVehicleCatalog",
  TAGS.vehicles,
  (): { vehicles: VehicleRow[]; generations: VehicleGenerationRow[] } => ({ vehicles: [...VEHICLES], generations: [...VEHICLE_GENERATIONS] }),
);

/** صور الأجيال الحقيقية — فارغة حتى تُرفع من لوحة التحكم */
export const listVehicleImages = defineReader("listVehicleImages", TAGS.vehicles, (): VehicleImageRow[] => [...VEHICLE_IMAGES]);

/** أجيال موديل بترتيبها من الأقدم — قائمة فارغة = الموديل بلا أجيال مسجلة فيُطلب منه السنة */
export function generationsOf<T extends Pick<VehicleGenerationRow, "vehicle_slug">>(generations: readonly T[], slug: string): T[] {
  return generations.filter((g) => g.vehicle_slug === slug);
}

/**
 * أجيال الموديل التي تطابق سنة: جيل واحد عادةً، وجيلان في سنة التحول. year_from الفارغة تعني
 * أقدم جيل (يغطي ما قبله)، وyear_to الفارغة الجيل الحالي.
 */
export function generationsForYear<T extends Pick<VehicleGenerationRow, "vehicle_slug" | "year_from" | "year_to">>(
  generations: readonly T[],
  slug: string,
  year: number,
): T[] {
  return generationsOf(generations, slug).filter((g) => (g.year_from === null || g.year_from <= year) && (g.year_to === null || year <= g.year_to));
}

/** صورة الجيل الحقيقية إن وُجدت — وبدونها لا يظهر تبديل «صورة / مخطط» */
export function imageOfGeneration(images: readonly VehicleImageRow[], generationId: string | null | undefined): VehicleImageRow | null {
  if (!generationId) return null;
  return images.find((i) => i.generation_id === generationId) ?? null;
}
