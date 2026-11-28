"use client";

import { useId } from "react";
import { KsaPlate } from "@/components/garage/KsaPlate";
import type { VehicleRow } from "@/lib/data/vehicles";
import { brandsOf } from "@/lib/data/vehicles";
import { toArabicDigits } from "@/lib/format";
import { saveVehicleToGarage, vehicleLabel, type GaragedVehicle } from "@/lib/garage";

/** ما يحتاجه الطلب عن السيارة */
export interface ChosenVehicle {
  vehicle_id: string | null;
  vehicle_slug: string | null;
  vehicle_label: string;
}

export type VehicleMode = { kind: "garage"; id: string } | { kind: "list" } | { kind: "other" };

export interface VehicleDraft {
  mode: VehicleMode;
  brand: string;
  slug: string;
  year: string;
  otherText: string;
}

export const EMPTY_VEHICLE: VehicleDraft = { mode: { kind: "list" }, brand: "", slug: "", year: "", otherText: "" };

const THIS_YEAR = new Date().getFullYear();
/** سنوات الموديل: من السنة القادمة إلى ١٩٩٠ */
export const MODEL_YEARS = Array.from({ length: THIS_YEAR + 2 - 1990 }, (_, i) => THIS_YEAR + 1 - i);

/** المسودة الأولى: آخر سيارة في كراجي إن وُجدت (أو المطلوبة بالرابط)، وإلا الاختيار من القائمة */
export function initialVehicleDraft(garage: GaragedVehicle[], preferredId?: string): VehicleDraft {
  const pick = garage.find((v) => v.id === preferredId) ?? garage[garage.length - 1];
  return pick ? { ...EMPTY_VEHICLE, mode: { kind: "garage", id: pick.id } } : EMPTY_VEHICLE;
}

/** السيارة كما تُرسل مع الطلب، أو null إن كان الاختيار ناقصاً */
export function resolveVehicle(draft: VehicleDraft, garage: GaragedVehicle[], vehicles: readonly VehicleRow[]): ChosenVehicle | null {
  if (draft.mode.kind === "garage") {
    const id = draft.mode.id;
    const v = garage.find((g) => g.id === id);
    return v ? { vehicle_id: v.id, vehicle_slug: v.slug ?? null, vehicle_label: vehicleLabel(v) } : null;
  }
  if (draft.mode.kind === "other") {
    const text = draft.otherText.trim();
    return text.length >= 3 ? { vehicle_id: null, vehicle_slug: null, vehicle_label: text } : null;
  }
  const row = vehicles.find((v) => v.slug === draft.slug);
  const year = Number(draft.year);
  if (!row || !year) return null;
  return { vehicle_id: null, vehicle_slug: row.slug, vehicle_label: vehicleLabel({ make: row.brand_ar, model: row.model_ar, year }) };
}

/**
 * يحفظ سيارة اختارها العميل من القائمة في «كراجي» بعد إرسال الطلب، فلا نسأله عنها مرة ثانية.
 * سيارة كراجي ترجع كما هي، و«سيارة ثانية» المكتوبة لا تُحفظ.
 */
export function rememberVehicle(draft: VehicleDraft, chosen: ChosenVehicle, vehicles: readonly VehicleRow[], garage: GaragedVehicle[]): ChosenVehicle {
  if (draft.mode.kind !== "list") return chosen;
  const row = vehicles.find((v) => v.slug === draft.slug);
  const year = Number(draft.year);
  if (!row || !year) return chosen;
  const existing = garage.find((g) => g.slug === row.slug && g.year === year);
  if (existing) return { ...chosen, vehicle_id: existing.id };
  const saved = saveVehicleToGarage({
    make: row.brand_ar,
    model: row.model_ar,
    year,
    trim: "",
    vin: "",
    plate: "—",
    slug: row.slug,
    body: row.body,
  });
  return { ...chosen, vehicle_id: saved.id };
}

/**
 * اختيار السيارة: من كراجي، أو الماركة والموديل والسنة من src/data/vehicles، أو «سيارتك مو في
 * القائمة؟» بكتابة حرة. القوائم عناصر select أصلية تعمل بلوحة المفاتيح وقارئ الشاشة.
 */
export function VehicleField({
  vehicles,
  garage,
  draft,
  onChange,
  notListedNote,
  legend = "السيارة",
}: {
  /** الموديلات المسموحة في هذا الطلب */
  vehicles: readonly VehicleRow[];
  garage: GaragedVehicle[];
  draft: VehicleDraft;
  onChange: (draft: VehicleDraft) => void;
  /** سطر تحت «سيارتك مو في القائمة؟» */
  notListedNote: string;
  legend?: string;
}) {
  const id = useId();
  const brands = brandsOf(vehicles);
  const models = vehicles.filter((v) => v.brand_ar === draft.brand);
  const set = (patch: Partial<VehicleDraft>) => onChange({ ...draft, ...patch });
  const isGarage = (gid: string) => draft.mode.kind === "garage" && draft.mode.id === gid;

  return (
    <fieldset className="choice-set vehicle-field">
      <legend className="label">{legend}</legend>
      <div className="choice-cards">
        <div className="choice-row">
          {garage.map((v) => (
            <label key={v.id} className="choice-opt">
              <input
                type="radio"
                className="sr-only"
                name="vehicle"
                value={`garage:${v.id}`}
                checked={isGarage(v.id)}
                onChange={() => set({ mode: { kind: "garage", id: v.id } })}
              />
              <span className="choice-face choice-face-row">
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="choice-label">{vehicleLabel(v)}</span>{" "}
                  <span className="choice-hint">من كراجي</span>
                </span>
                {v.plate && v.plate !== "—" && <KsaPlate plate={v.plate} />}
              </span>
            </label>
          ))}
          <label className="choice-opt">
            <input
              type="radio"
              className="sr-only"
              name="vehicle"
              value="list"
              checked={draft.mode.kind === "list"}
              onChange={() => set({ mode: { kind: "list" } })}
            />
            <span className="choice-face">
              <span className="choice-label">{garage.length > 0 ? "سيارة ثانية من القائمة" : "اختر سيارتك من القائمة"}</span>{" "}
              <span className="choice-hint">الماركة والموديل والسنة</span>
            </span>
          </label>
          <label className="choice-opt">
            <input
              type="radio"
              className="sr-only"
              name="vehicle"
              value="other"
              checked={draft.mode.kind === "other"}
              onChange={() => set({ mode: { kind: "other" } })}
            />
            <span className="choice-face">
              <span className="choice-label">سيارتك مو في القائمة؟</span>{" "}
              <span className="choice-hint">{notListedNote}</span>
            </span>
          </label>
        </div>
      </div>

      {draft.mode.kind === "list" && (
        <div className="vehicle-selects">
          <div>
            <label className="label" htmlFor={`${id}-brand`}>
              الماركة
            </label>
            <select id={`${id}-brand`} name="brand" autoComplete="off" value={draft.brand} onChange={(e) => set({ brand: e.target.value, slug: "" })}>
              <option value="">اختر الماركة</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`${id}-model`}>
              الموديل
            </label>
            <select id={`${id}-model`} name="model" autoComplete="off" value={draft.slug} disabled={!draft.brand} onChange={(e) => set({ slug: e.target.value })}>
              <option value="">{draft.brand ? "اختر الموديل" : "اختر الماركة أول"}</option>
              {models.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.model_ar}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`${id}-year`}>
              السنة
            </label>
            <select id={`${id}-year`} name="year" autoComplete="off" value={draft.year} onChange={(e) => set({ year: e.target.value })}>
              <option value="">اختر السنة</option>
              {MODEL_YEARS.map((y) => (
                <option key={y} value={y}>
                  {toArabicDigits(y)}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {draft.mode.kind === "other" && (
        <div style={{ marginTop: 10 }}>
          <label className="label" htmlFor={`${id}-other`}>
            اكتب سيارتك
          </label>
          <input
            id={`${id}-other`}
            name="vehicle_text"
            className="input"
            value={draft.otherText}
            onChange={(e) => set({ otherText: e.target.value })}
            placeholder="الماركة والموديل والسنة، مثل: بيجو 3008 2021"
            autoComplete="off"
          />
        </div>
      )}
    </fieldset>
  );
}
