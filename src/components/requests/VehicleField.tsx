"use client";

import { useEffect, useId, useRef, useState } from "react";
import { KsaPlate } from "@/components/garage/KsaPlate";
import { Icon } from "@/components/ui/Icon";
import { VehiclePicker } from "@/components/vehicle/VehiclePicker";
import { useStoredVehicleDraft, writeCurrentVehicle } from "@/lib/current-vehicle";
import { vehicleLabel, type GaragedVehicle } from "@/lib/garage";
import { useGaragedVehicles, useHydrated } from "@/lib/local-store";
import {
  EMPTY_VEHICLE,
  garageDraft,
  initialVehicleDraft,
  rememberVehicle,
  resolveVehicle,
  type ChosenVehicle,
  type VehicleCatalog,
  type VehicleDraft,
} from "@/lib/vehicle-choice";

export interface VehicleChoice {
  hydrated: boolean;
  garage: GaragedVehicle[];
  draft: VehicleDraft;
  /** السيارة كما تُرسل مع الطلب، أو null والاختيار ناقص */
  chosen: ChosenVehicle | null;
  setDraft: (draft: VehicleDraft) => void;
  /** بعد إرسال الطلب: يحفظ سيارة القائمة في كراجي ويرجّعها بمعرّفها */
  remember: () => ChosenVehicle | null;
}

/**
 * سيارة الصفحة: من الرابط (‎?vehicle=‎ من كراجي) أولاً، ثم «سيارتك الحالية» في الجلسة، ثم آخر
 * سيارة في كراجي. كل تغيير يُحفظ في الجلسة، فالاختيار يبقى بين القطع والمفاتيح والحجز والسطحة.
 */
export function useVehicleChoice(catalog: VehicleCatalog, options: { preferredId?: string; fresh?: boolean } = {}): VehicleChoice {
  const hydrated = useHydrated();
  const garage = useGaragedVehicles();
  const stored = useStoredVehicleDraft();
  const [touched, setTouched] = useState(false);

  const inGarage = (id: string) => garage.some((v) => v.id === id);
  const preferredId = !touched && options.preferredId && inGarage(options.preferredId) ? options.preferredId : null;
  const storedValid = stored && (stored.mode.kind !== "garage" || inGarage(stored.mode.id)) ? stored : null;

  let draft = EMPTY_VEHICLE;
  if (hydrated) {
    if (preferredId) draft = garageDraft(preferredId);
    else if (options.fresh && !touched) draft = EMPTY_VEHICLE;
    else draft = storedValid ?? initialVehicleDraft(garage);
  }

  // السيارة المطلوبة بالرابط تصير سيارة الجلسة، فتبقى في الصفحة التالية
  useEffect(() => {
    if (preferredId) writeCurrentVehicle(garageDraft(preferredId));
  }, [preferredId]);

  const chosen = hydrated ? resolveVehicle(draft, garage, catalog) : null;

  return {
    hydrated,
    garage,
    draft,
    chosen,
    setDraft: (next) => {
      setTouched(true);
      writeCurrentVehicle(next);
    },
    remember: () => {
      if (!chosen) return null;
      const saved = rememberVehicle(draft, chosen, catalog, garage);
      if (saved.vehicle_id && draft.mode.kind === "list") writeCurrentVehicle(garageDraft(saved.vehicle_id));
      return saved;
    },
  };
}

/**
 * السيارة في كل طلب: شريحة بالسيارة المختارة وزر «تغيير»، وتغييرها يفتح منتقي السيارة الموحد —
 * سيارات كراجي أولاً، ثم ماركة وموديل وجيل كأزرار كبيرة، و«سيارتك مو في القائمة؟» بكتابة حرة.
 */
export function VehicleField({
  catalog,
  choice,
  notListedNote,
  legend = "السيارة",
  chipHint,
  startOpen = false,
}: {
  catalog: VehicleCatalog;
  choice: VehicleChoice;
  /** سطر تحت حقل «سيارتك مو في القائمة؟» */
  notListedNote: string;
  legend?: string;
  /** سطر تحت اسم السيارة في الشريحة */
  chipHint?: string;
  /** المنتقي مفتوح من أول (‎?new=1‎) */
  startOpen?: boolean;
}) {
  const id = useId();
  const { garage, draft, chosen, setDraft } = choice;
  const [editing, setEditing] = useState(startOpen);
  const changeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const otherRef = useRef<HTMLInputElement>(null);
  const focusChip = useRef(false);
  const focusOther = useRef(false);
  const open = editing || !chosen;
  const isOther = draft.mode.kind === "other";

  // بعد اعتماد سيارة يرجع التركيز لزر «تغيير» بدل أن يضيع مع إغلاق المنتقي
  useEffect(() => {
    if (!open && focusChip.current) {
      focusChip.current = false;
      changeRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  // حقل الكتابة ظهر بضغطة «سيارتك مو في القائمة؟»، فالكتابة هي الخطوة التالية
  useEffect(() => {
    if (isOther && focusOther.current) {
      focusOther.current = false;
      otherRef.current?.focus({ preventScroll: true });
    }
  }, [isOther]);

  function close() {
    focusChip.current = true;
    setEditing(false);
  }

  function pick(next: VehicleDraft) {
    setDraft(next);
    if (resolveVehicle(next, garage, catalog) && next.mode.kind !== "other") close();
  }

  if (!open && chosen) {
    const defaultHint = draft.mode.kind === "garage" ? "من كراجي" : isOther ? "نتأكد منها معك على واتساب" : "تنحفظ في كراجي مع أول طلب";
    return (
      <div className="vehicle-field" role="group" aria-label={legend}>
        <div className="label" aria-hidden="true">
          {legend}
        </div>
        <div className="card vchip">
          <span className="tile-ic">
            <Icon name="car" size={22} strokeWidth={1.75} />
          </span>
          <div className="vchip-text">
            <div className="vchip-label">{chosen.vehicle_label}</div>
            <div className="vchip-hint">{chipHint ?? defaultHint}</div>
          </div>
          <button
            ref={changeRef}
            type="button"
            className="chg"
            aria-label={`تغيير السيارة: ${chosen.vehicle_label}`}
            onClick={() => {
              setEditing(true);
              requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
            }}
          >
            تغيير
          </button>
        </div>
      </div>
    );
  }

  const isGarage = (gid: string) => draft.mode.kind === "garage" && draft.mode.id === gid;
  const listValue = draft.mode.kind === "list" ? draft : EMPTY_VEHICLE;

  return (
    <div className="vehicle-field" role="group" aria-label={legend}>
      <div className="label" aria-hidden="true">
        {legend}
      </div>
      <div ref={panelRef} tabIndex={-1} className="card vpanel">
        {garage.length > 0 && (
          <div className="vpanel-sec">
            <p id={`${id}-garage`} className="vpick-title">
              من كراجي
            </p>
            <div className="vbtn-list" role="group" aria-labelledby={`${id}-garage`}>
              {[...garage].reverse().map((v) => (
                <button key={v.id} type="button" className="vbtn vbtn-row" aria-pressed={isGarage(v.id)} onClick={() => pick(garageDraft(v.id))}>
                  <span className="vbtn-row-label">{vehicleLabel(v)}</span>
                  {v.plate && v.plate !== "—" && <KsaPlate plate={v.plate} />}
                </button>
              ))}
            </div>
          </div>
        )}

        {isOther ? (
          <div className="vpanel-sec">
            <label className="vpick-title" htmlFor={`${id}-other`}>
              اكتب سيارتك
            </label>
            <input
              ref={otherRef}
              id={`${id}-other`}
              name="vehicle_text"
              className="input"
              value={draft.otherText}
              onChange={(e) => setDraft({ ...draft, otherText: e.target.value })}
              placeholder="الماركة والموديل والسنة، مثل: بيجو 3008 2021"
              autoComplete="off"
            />
            <p className="hint">{notListedNote}</p>
            <div className="vpanel-actions">
              <button type="button" className="btn btn-secondary" aria-disabled={!chosen} onClick={() => chosen && close()}>
                <Icon name="check" size={18} />
                اعتمد هذي السيارة
              </button>
              <button type="button" className="vpick-more" onClick={() => setDraft({ ...EMPTY_VEHICLE, otherText: draft.otherText })}>
                اختر من القائمة
              </button>
            </div>
          </div>
        ) : (
          <div className="vpanel-sec">
            {garage.length > 0 && <p className="vpanel-or">أو سيارة ثانية</p>}
            <VehiclePicker
              catalog={catalog}
              value={listValue}
              onChange={(value) => pick({ ...EMPTY_VEHICLE, ...value, otherText: draft.otherText })}
              onNotListed={() => {
                // يبقى اللوح مفتوحاً والعميل يكتب، حتى «اعتمد هذي السيارة»
                focusOther.current = true;
                setEditing(true);
                setDraft({ ...EMPTY_VEHICLE, mode: { kind: "other" }, otherText: draft.otherText });
              }}
            />
          </div>
        )}

        {chosen && editing && (
          <button type="button" className="vpick-more vpanel-cancel" onClick={close}>
            إبقاء {chosen.vehicle_label}
          </button>
        )}
      </div>
    </div>
  );
}
