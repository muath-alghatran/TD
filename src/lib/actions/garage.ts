"use server";
/**
 * «كراجي» للعميل الداخل: طلباته ووثائق صيانته من القاعدة بجلسته (RLS: صفوفه فقط). الزائر يرجع له null
 * فتبقى سياراته على جهازه بلا طلبات ولا وثائق. لا ترمي: كراجي يبقى كما هو إن تعذّرت القراءة.
 */
import { sessionExecutor } from "@/lib/db/exec";
import { eq, inList } from "@/lib/db/exec/types";
import { getSession } from "@/lib/db/session";
import { riyadhDate } from "@/lib/domain/working-hours";

export interface GarageDocument {
  id: string;
  request_id: string;
  number: string;
  /** «2026-12-05» بتوقيت الرياض */
  issued_at: string;
  services: string[];
}

/** سيارة الحساب (customer_vehicles) كما يعرضها كراجي: بيانات العرض تُشتق من كتالوج السيارات بـ vehicle_slug وgeneration_id */
export interface AccountVehicle {
  id: string;
  vehicle_slug: string | null;
  generation_id: string | null;
  year: number | null;
  label: string;
  vin: string | null;
  /** نص اللوحة المحفوظ، أو null */
  plate: string | null;
  created_at: string;
}

export interface GarageData {
  /** سيارات حسابه (كراجي الضيف ينضم لحسابه عند الدخول)، الأقدم أولاً */
  vehicles: AccountVehicle[];
  /** معرّف سيارة كراجي ← عدد طلباتها */
  counts: Record<string, number>;
  /** معرّف سيارة كراجي ← وثائقها، الأحدث أولاً */
  documents: Record<string, GarageDocument[]>;
}

/** نص اللوحة من عمود plate (json: {text}) */
function plateText(plate: unknown): string | null {
  if (plate && typeof plate === "object" && "text" in plate && typeof plate.text === "string" && plate.text.trim()) return plate.text.trim();
  return null;
}

export async function loadGarageData(): Promise<GarageData | null> {
  const session = await getSession();
  if (session.kind !== "customer") return null;
  try {
    const db = await sessionExecutor();
    const vehicleRows = await db.select("customer_vehicles", {
      columns: ["id", "vehicle_slug", "generation_id", "year", "label", "vin", "plate", "created_at"],
      filters: [eq("customer_id", session.customer.id)],
      order: [{ column: "created_at", ascending: true }],
      limit: 50,
    });
    const vehicles: AccountVehicle[] = vehicleRows.map((v) => ({
      id: v.id,
      vehicle_slug: v.vehicle_slug,
      generation_id: v.generation_id,
      year: v.year,
      label: v.label,
      vin: v.vin,
      plate: plateText(v.plate),
      created_at: v.created_at,
    }));
    const requests = await db.select("requests", {
      columns: ["id", "vehicle_id"],
      filters: [eq("customer_id", session.customer.id)],
      order: [{ column: "submitted_at", ascending: false }],
      limit: 200,
    });
    const vehicleOf = new Map<string, string>();
    const counts: Record<string, number> = {};
    for (const r of requests) {
      if (!r.vehicle_id) continue;
      vehicleOf.set(r.id, r.vehicle_id);
      counts[r.vehicle_id] = (counts[r.vehicle_id] ?? 0) + 1;
    }
    const documents: Record<string, GarageDocument[]> = {};
    if (vehicleOf.size > 0) {
      const rows = await db.select("maintenance_documents", {
        columns: ["id", "request_id", "number", "issued_at", "services"],
        filters: [inList("request_id", [...vehicleOf.keys()])],
        order: [{ column: "issued_at", ascending: false }],
      });
      for (const d of rows) {
        const vehicle = d.request_id ? vehicleOf.get(d.request_id) : undefined;
        if (!vehicle || !d.request_id) continue;
        (documents[vehicle] ??= []).push({ id: d.id, request_id: d.request_id, number: d.number, issued_at: riyadhDate(d.issued_at), services: d.services });
      }
    }
    return { vehicles, counts, documents };
  } catch (error) {
    console.error("[garage] تعذّرت قراءة طلبات كراجي", error);
    return null;
  }
}
