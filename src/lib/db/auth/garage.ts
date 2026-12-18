/**
 * «كراجي» الضيف ← حسابه عند الدخول (برومت v3.0 §4.1): السيارات تبقى على جهازه كما هي، ونسخة منها
 * تُرفع إلى customer_vehicles بنفس المعرّفات، فتبقى روابط الطلبات (vehicle_id) و?vehicle= صالحة.
 *
 * إدراج فقط: السيارة الموجودة في الحساب بنفس المعرّف لا تُستبدل بنسخة الجهاز (قد تكون عُدّلت من جهاز
 * آخر)، والمعرّف المسجّل لحساب آخر (جهاز مشترك) يُترك. RLS تضمن أن العميل لا يكتب إلا لنفسه.
 */
import type { GarageVehicleInput } from "@/lib/validation/auth";
import { toDbError } from "../errors";
import { inList, type Executor } from "../exec/types";
import type { CustomerVehiclesRow } from "../types";

/** نفس قيد customer_vehicles.vin */
const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

export type GarageRow = Pick<CustomerVehiclesRow, "id" | "customer_id" | "vehicle_slug" | "generation_id" | "year" | "label" | "vin" | "plate" | "nickname">;

/** «تويوتا كامري 2022»، أو بالجيل، أو الماركة والموديل — مثل vehicleLabel في src/lib/garage.ts */
function labelOf(v: GarageVehicleInput): string {
  const name = v.model.startsWith(v.make) ? v.model : [v.make, v.model].filter(Boolean).join(" ");
  const tail = v.year > 0 ? String(v.year) : (v.generationLabel ?? "");
  const label = [name, tail].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  return (label || "سيارة").slice(0, 120);
}

/** سيارة الجهاز ← صف customer_vehicles. slugs/generations: المعروف في القاعدة، وغيره null */
export function garageRow(v: GarageVehicleInput, customerId: string, known: { slugs: ReadonlySet<string>; generations: ReadonlySet<string> }): GarageRow {
  const vin = v.vin.toUpperCase();
  const plate = v.plate && v.plate !== "—" ? v.plate : null;
  return {
    id: v.id,
    customer_id: customerId,
    vehicle_slug: v.slug && known.slugs.has(v.slug) ? v.slug : null,
    generation_id: v.generationId && known.generations.has(v.generationId) ? v.generationId : null,
    year: v.year >= 1950 && v.year <= 2100 ? v.year : null,
    label: labelOf(v),
    vin: VIN_PATTERN.test(vin) ? vin : null,
    plate: plate ? { text: plate } : null,
    nickname: null,
  };
}

async function knownKeys(db: Executor, vehicles: readonly GarageVehicleInput[]) {
  const slugs = [...new Set(vehicles.map((v) => v.slug).filter((s): s is string => !!s))];
  const gens = [...new Set(vehicles.map((v) => v.generationId).filter((g): g is string => !!g))];
  const [slugRows, genRows] = await Promise.all([
    slugs.length ? db.select("vehicles", { columns: ["slug"], filters: [inList("slug", slugs)] }) : Promise.resolve([]),
    gens.length ? db.select("vehicle_generations", { columns: ["id"], filters: [inList("id", gens)] }) : Promise.resolve([]),
  ]);
  return { slugs: new Set(slugRows.map((r) => r.slug)), generations: new Set(genRows.map((r) => r.id)) };
}

/** يرفع سيارات الجهاز للحساب ويعيد عدد ما أُضيف. لا يرمي: كراجي لا تمنع الدخول */
export async function uploadGuestGarage(db: Executor, customerId: string, vehicles: readonly GarageVehicleInput[]): Promise<number> {
  if (vehicles.length === 0) return 0;
  let known: { slugs: ReadonlySet<string>; generations: ReadonlySet<string> };
  try {
    known = await knownKeys(db, vehicles);
  } catch {
    known = { slugs: new Set(), generations: new Set() };
  }
  let added = 0;
  for (const v of vehicles) {
    try {
      await db.insert("customer_vehicles", garageRow(v, customerId, known));
      added += 1;
    } catch (error) {
      const e = toDbError(error);
      // 23505: السيارة في الحساب من قبل، أو معرّفها لحساب آخر على نفس الجهاز — تُترك
      if (e.code !== "23505") console.warn("[garage] سيارة لم تُرفع للحساب", e.code, String(e.dbMessage));
    }
  }
  return added;
}
