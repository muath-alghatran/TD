import "server-only";
import type { VehicleGenerationRow } from "@/data/vehicle-generations";
import type { VehicleImageRow } from "@/data/vehicle-images";
import type { VehicleRow } from "@/data/vehicles";
import { readTable } from "@/lib/db/content";
import { eq, type Filter } from "@/lib/db/exec/types";
import { defineReader } from "./define";
import { TAGS } from "./tags";

const VEHICLE_COLUMNS = ["slug", "brand_ar", "model_ar", "brand_en", "model_en", "priority", "body", "enabled"] as const satisfies readonly (keyof VehicleRow)[];
const GENERATION_COLUMNS = ["id", "vehicle_slug", "code", "label", "year_from", "year_to", "body", "verified"] as const satisfies readonly (keyof VehicleGenerationRow)[];

async function readVehicles(filters: Filter[] = [], limit?: number): Promise<VehicleRow[]> {
  return (await readTable("vehicles", {
    columns: VEHICLE_COLUMNS,
    filters,
    order: [{ column: "sort" }, { column: "slug" }],
    ...(limit === undefined ? {} : { limit }),
  })) as unknown as VehicleRow[];
}

async function readGenerations(filters: Filter[] = [], limit?: number): Promise<VehicleGenerationRow[]> {
  return (await readTable("vehicle_generations", {
    columns: GENERATION_COLUMNS,
    filters,
    order: [{ column: "sort" }, { column: "id" }],
    ...(limit === undefined ? {} : { limit }),
  })) as unknown as VehicleGenerationRow[];
}

/** كل الموديلات السبعين — لكراجي (يقبل الكل مع «أخرى») */
export const listVehicles = defineReader("listVehicles", TAGS.vehicles, () => readVehicles());

/** المفعّلة في متجر القطع ومتجر المفاتيح ومنتقي السيارة (أولوية A) */
export const listEnabledVehicles = defineReader("listEnabledVehicles", TAGS.vehicles, () => readVehicles([eq("enabled", true)]));

export const getVehicle = defineReader("getVehicle", TAGS.vehicles, async (slug: string): Promise<VehicleRow | null> => {
  const [row] = await readVehicles([eq("slug", slug)], 1);
  return row ?? null;
});

/** أجيال الموديلات المفعّلة — مسودة حتى يراجعها المالك (verified: false) */
export const listVehicleGenerations = defineReader("listVehicleGenerations", TAGS.vehicles, () => readGenerations());

export const getVehicleGeneration = defineReader("getVehicleGeneration", TAGS.vehicles, async (id: string): Promise<VehicleGenerationRow | null> => {
  const [row] = await readGenerations([eq("id", id)], 1);
  return row ?? null;
});

/**
 * ما يقرأ منه منتقي السيارة الموحد في كل الصفحات: قائمة ماركات وموديلات واحدة (السبعون كلها)
 * وأجيال المفعّل منها. الموديل بلا أجيال مسجلة يطلب السنة.
 */
export const getVehicleCatalog = defineReader(
  "getVehicleCatalog",
  TAGS.vehicles,
  async (): Promise<{ vehicles: VehicleRow[]; generations: VehicleGenerationRow[] }> => {
    const [vehicles, generations] = await Promise.all([readVehicles(), readGenerations()]);
    return { vehicles, generations };
  },
);

/** صور الأجيال الحقيقية — فارغة حتى تُرفع من لوحة التحكم */
export const listVehicleImages = defineReader("listVehicleImages", TAGS.vehicles, async (): Promise<VehicleImageRow[]> =>
  (await readTable("vehicle_images", { columns: ["generation_id", "image_url", "alt"], order: [{ column: "sort" }, { column: "generation_id" }] })) as unknown as VehicleImageRow[],
);
