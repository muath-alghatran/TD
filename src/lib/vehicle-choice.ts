/**
 * اختيار السيارة الموحد (برومت v2.0، القسم 5): المسودة التي يبنيها منتقي السيارة — ماركة ثم
 * موديل ثم جيل، والموديل بلا أجيال مسجلة يطلب السنة — وكيف تتحول إلى سيارة الطلب. منطق صرف
 * بلا واجهة: الواجهة في src/components/vehicle/VehiclePicker.tsx وsrc/components/requests/VehicleField.tsx.
 */
import { generationsForYear, generationsOf, type BodyType, type VehicleGenerationRow, type VehicleRow } from "@/lib/data/vehicles";
import { saveVehicleToGarage, vehicleLabel, type GaragedVehicle } from "./garage";

export type VehicleMode = { kind: "garage"; id: string } | { kind: "list" } | { kind: "other" };

export interface VehicleDraft {
  mode: VehicleMode;
  /** brand_ar من جدول vehicles */
  brand: string;
  slug: string;
  /** الجيل المختار — للموديل بأجيال مسجلة */
  generationId: string;
  /** سنة الصنع — للموديل بلا أجيال مسجلة */
  year: string;
  /** «سيارتك مو في القائمة؟»: الماركة والموديل والسنة بكتابة حرة */
  otherText: string;
}

export const EMPTY_VEHICLE: VehicleDraft = { mode: { kind: "list" }, brand: "", slug: "", generationId: "", year: "", otherText: "" };

/** ما يقرأ منه المنتقي: قائمة ماركات وموديلات واحدة لكل الصفحات، وأجيالها */
export interface VehicleCatalog {
  vehicles: readonly VehicleRow[];
  generations: readonly VehicleGenerationRow[];
}

/** ما يحتاجه الطلب عن السيارة */
export interface ChosenVehicle {
  vehicle_id: string | null;
  vehicle_slug: string | null;
  vehicle_label: string;
  /** الجيل إن عُرف: المختار من المنتقي، أو المحفوظ مع سيارة كراجي، أو المستنتج من سنتها */
  generation_id: string | null;
}

/** أعمدة السيارة في جدول requests */
export type RequestVehicle = Pick<ChosenVehicle, "vehicle_id" | "vehicle_slug" | "vehicle_label"> & { vehicle_generation_id: string | null };

export function requestVehicle(chosen: ChosenVehicle): RequestVehicle {
  return {
    vehicle_id: chosen.vehicle_id,
    vehicle_slug: chosen.vehicle_slug,
    vehicle_label: chosen.vehicle_label,
    vehicle_generation_id: chosen.generation_id,
  };
}

const FIRST_MODEL_YEAR = 1990;

/** سنوات الصنع من السنة القادمة إلى 1990 — للموديل بلا أجيال مسجلة */
export function modelYears(now: Date = new Date()): number[] {
  const newest = now.getFullYear() + 1;
  return Array.from({ length: newest - FIRST_MODEL_YEAR + 1 }, (_, i) => newest - i);
}

export function isModelYear(year: number, now: Date = new Date()): boolean {
  return Number.isInteger(year) && year >= FIRST_MODEL_YEAR && year <= now.getFullYear() + 1;
}

/** الجيل الذي يغطي كل السنوات (موديل بجيل واحد) لا يُكتب في اسم السيارة ولا يُسأل عنه */
export function coversAllYears(generation: Pick<VehicleGenerationRow, "year_from" | "year_to">): boolean {
  return generation.year_from === null && generation.year_to === null;
}

/** ما يُلحق باسم السيارة عن جيلها: «2017-2024»، أو لا شيء للجيل الوحيد */
export function generationTail(generation: Pick<VehicleGenerationRow, "label" | "year_from" | "year_to">): string {
  return coversAllYears(generation) ? "" : generation.label;
}

/**
 * جيل سيارة من كراجي: المحفوظ معها، أو المستنتج من موديلها وسنتها حين يطابق جيلاً واحداً.
 * سنة التحول بين جيلين تطابق اثنين فلا يُجزم (تُرجع القائمة في candidates ليختار العميل).
 */
export function garagedGeneration(
  vehicle: Pick<GaragedVehicle, "slug" | "year" | "generationId">,
  generations: readonly VehicleGenerationRow[],
): { generation: VehicleGenerationRow | null; candidates: VehicleGenerationRow[] } {
  if (!vehicle.slug) return { generation: null, candidates: [] };
  const all = generationsOf(generations, vehicle.slug);
  const saved = all.find((g) => g.id === vehicle.generationId);
  if (saved) return { generation: saved, candidates: [saved] };
  if (all.length === 1) return { generation: all[0], candidates: all };
  const byYear = vehicle.year > 0 ? generationsForYear(generations, vehicle.slug, vehicle.year) : all;
  return { generation: byYear.length === 1 ? byYear[0] : null, candidates: byYear };
}

/** مسودة تختار سيارة من كراجي */
export function garageDraft(id: string): VehicleDraft {
  return { ...EMPTY_VEHICLE, mode: { kind: "garage", id } };
}

/** المسودة الأولى: السيارة المطلوبة بالرابط، وإلا آخر سيارة في كراجي، وإلا الاختيار من القائمة */
export function initialVehicleDraft(garage: readonly GaragedVehicle[], preferredId?: string): VehicleDraft {
  const pick = garage.find((v) => v.id === preferredId) ?? garage[garage.length - 1];
  return pick ? garageDraft(pick.id) : EMPTY_VEHICLE;
}

/** الخطوة التي وصلها الاختيار من القائمة */
export type PickerStep = "brand" | "model" | "generation" | "year" | "done";

export function pickerStep(draft: Pick<VehicleDraft, "brand" | "slug" | "generationId" | "year">, catalog: VehicleCatalog): PickerStep {
  if (!draft.brand) return "brand";
  const row = catalog.vehicles.find((v) => v.slug === draft.slug && v.brand_ar === draft.brand);
  if (!row) return "model";
  const generations = generationsOf(catalog.generations, row.slug);
  if (generations.length === 0) return isModelYear(Number(draft.year)) ? "done" : "year";
  if (generations.length === 1) return "done";
  return generations.some((g) => g.id === draft.generationId) ? "done" : "generation";
}

/** الجيل الذي تدل عليه مسودة القائمة: المختار، أو الوحيد للموديل بجيل واحد */
function listGeneration(draft: VehicleDraft, row: VehicleRow, catalog: VehicleCatalog): VehicleGenerationRow | null {
  const generations = generationsOf(catalog.generations, row.slug);
  if (generations.length === 1) return generations[0];
  return generations.find((g) => g.id === draft.generationId) ?? null;
}

/** السيارة كما تُرسل مع الطلب، أو null إن كان الاختيار ناقصاً */
export function resolveVehicle(draft: VehicleDraft, garage: readonly GaragedVehicle[], catalog: VehicleCatalog): ChosenVehicle | null {
  if (draft.mode.kind === "garage") {
    const id = draft.mode.id;
    const v = garage.find((g) => g.id === id);
    if (!v) return null;
    return {
      vehicle_id: v.id,
      vehicle_slug: v.slug ?? null,
      vehicle_label: vehicleLabel(v),
      generation_id: garagedGeneration(v, catalog.generations).generation?.id ?? null,
    };
  }
  if (draft.mode.kind === "other") {
    const text = draft.otherText.trim();
    return text.length >= 3 ? { vehicle_id: null, vehicle_slug: null, vehicle_label: text, generation_id: null } : null;
  }
  if (pickerStep(draft, catalog) !== "done") return null;
  const row = catalog.vehicles.find((v) => v.slug === draft.slug);
  if (!row) return null;
  const generation = listGeneration(draft, row, catalog);
  const label = generation
    ? vehicleLabel({ make: row.brand_ar, model: row.model_ar, year: 0, generationLabel: generationTail(generation) })
    : vehicleLabel({ make: row.brand_ar, model: row.model_ar, year: Number(draft.year) });
  return { vehicle_id: null, vehicle_slug: row.slug, vehicle_label: label, generation_id: generation?.id ?? null };
}

/** هيكل رسم السيارة حين لا سيارة مختارة، أو حين السيارة مكتوبة كتابة حرة وليست من القائمة */
export const DEFAULT_BODY: BodyType = "sedan-mid";

/** هيكل السيارة المختارة لمخطط السيارة: من جيلها إن عُرف، ثم من موديلها، وإلا الهيكل الافتراضي */
export function bodyOfChosen(chosen: Pick<ChosenVehicle, "vehicle_slug" | "generation_id"> | null, catalog: VehicleCatalog): BodyType {
  if (!chosen) return DEFAULT_BODY;
  const generation = chosen.generation_id ? catalog.generations.find((g) => g.id === chosen.generation_id) : undefined;
  if (generation) return generation.body;
  return catalog.vehicles.find((v) => v.slug === chosen.vehicle_slug)?.body ?? DEFAULT_BODY;
}

/** سجل كراجي لسيارة اختيرت من القائمة، أو null إن كان الاختيار ناقصاً أو ليس من القائمة */
export function garageRecordOf(draft: VehicleDraft, catalog: VehicleCatalog, plate = "—"): Omit<GaragedVehicle, "id" | "savedAt"> | null {
  if (draft.mode.kind !== "list" || pickerStep(draft, catalog) !== "done") return null;
  const row = catalog.vehicles.find((v) => v.slug === draft.slug);
  if (!row) return null;
  const generation = listGeneration(draft, row, catalog);
  return {
    make: row.brand_ar,
    model: row.model_ar,
    year: generation ? 0 : Number(draft.year),
    trim: "",
    vin: "",
    plate,
    slug: row.slug,
    body: generation?.body ?? row.body,
    ...(generation ? { generationId: generation.id, generationLabel: generationTail(generation), generationCode: generation.code ?? "" } : {}),
  };
}

/** نفس السيارة في كراجي: الموديل نفسه بالجيل نفسه، أو بالسنة نفسها حين لا جيل */
function sameGaraged(a: Pick<GaragedVehicle, "slug" | "year" | "generationId">, b: Pick<GaragedVehicle, "slug" | "year" | "generationId">): boolean {
  if (!a.slug || a.slug !== b.slug) return false;
  return a.generationId || b.generationId ? a.generationId === b.generationId : a.year === b.year;
}

/**
 * يحفظ سيارة اختارها العميل من القائمة في «كراجي» بعد إرسال الطلب، فلا نسأله عنها مرة ثانية.
 * سيارة كراجي ترجع كما هي، و«سيارتك مو في القائمة؟» المكتوبة لا تُحفظ. يرجّع السيارة ومسودتها
 * الجديدة (من كراجي) إن حُفظت.
 */
export function rememberVehicle(
  draft: VehicleDraft,
  chosen: ChosenVehicle,
  catalog: VehicleCatalog,
  garage: readonly GaragedVehicle[],
  save: (vehicle: Omit<GaragedVehicle, "id" | "savedAt">) => GaragedVehicle = saveVehicleToGarage,
): ChosenVehicle {
  const record = garageRecordOf(draft, catalog);
  if (!record) return chosen;
  const existing = garage.find((g) => sameGaraged(g, record));
  return { ...chosen, vehicle_id: (existing ?? save(record)).id };
}
