"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { BodyArt } from "@/components/vehicle/BodyArt";
import type { BodyType, VehicleRow } from "@/lib/data/vehicles";
import { brandsOf } from "@/lib/data/vehicles";
import { useMyRequests } from "@/lib/demo/hooks";
import { toArabicDigits } from "@/lib/format";
import { displayTrim, saveVehicleToGarage, vehicleLabel, type GaragedVehicle } from "@/lib/garage";
import { useGaragedVehicles } from "@/lib/local-store";
import { parseSaudiPlate } from "@/lib/saudi-plate";
import { groupVin, isCompleteVin } from "@/lib/vin";
import { MODEL_YEARS } from "@/components/requests/VehicleField";
import { KsaPlate } from "./KsaPlate";

const OTHER = "other";

function requestsWord(n: number): string {
  if (n === 0) return "لا طلبات بعد";
  if (n === 1) return "طلب واحد";
  if (n === 2) return "طلبان";
  if (n <= 10) return `${toArabicDigits(n)} طلبات`;
  return `${toArabicDigits(n)} طلباً`;
}

/** نوع هيكل سيارة كراجي: المحفوظ معها، أو من جدول السيارات بالماركة والموديل، أو سيدان متوسطة */
function bodyOf(v: GaragedVehicle, vehicles: readonly VehicleRow[]): BodyType {
  if (v.body) return v.body;
  const row = vehicles.find((r) => r.slug === v.slug) ?? vehicles.find((r) => r.brand_ar === v.make && r.model_ar === v.model);
  return row?.body ?? "sedan-mid";
}

/** إضافة سيارة: الماركة والموديل من src/data/vehicles مع «أخرى»، والسنة، واللوحة اختيارية */
function AddVehicleForm({ vehicles, onDone }: { vehicles: VehicleRow[]; onDone: () => void }) {
  const brands = brandsOf(vehicles);
  const [brand, setBrand] = useState("");
  const [otherBrand, setOtherBrand] = useState("");
  const [slug, setSlug] = useState("");
  const [otherModel, setOtherModel] = useState("");
  const [year, setYear] = useState("");
  const [plate, setPlate] = useState("");
  const [tried, setTried] = useState(false);

  const isOtherBrand = brand === OTHER;
  const models = vehicles.filter((v) => v.brand_ar === brand);
  const isOtherModel = isOtherBrand || slug === OTHER;
  const row = vehicles.find((v) => v.slug === slug);
  const make = isOtherBrand ? otherBrand.trim() : brand;
  const model = isOtherModel ? otherModel.trim() : (row?.model_ar ?? "");
  const plateOk = !plate.trim() || parseSaudiPlate(plate) !== null;
  const valid = Boolean(make && model && Number(year) && plateOk);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!valid) return;
    saveVehicleToGarage({
      make,
      model,
      year: Number(year),
      trim: "",
      vin: "",
      plate: plate.trim() || "—",
      ...(row && !isOtherModel ? { slug: row.slug, body: row.body } : {}),
    });
    onDone();
  }

  return (
    <form className="card garage-add" onSubmit={submit} noValidate aria-labelledby="add-title">
      <h2 id="add-title" className="t-disp" style={{ fontSize: 18 }}>
        أضف سيارتك
      </h2>
      <div className="vehicle-selects">
        <div>
          <label className="label" htmlFor="g-brand">
            الماركة
          </label>
          <select
            id="g-brand"
            name="brand"
            autoComplete="off"
            value={brand}
            onChange={(e) => {
              setBrand(e.target.value);
              setSlug("");
            }}
          >
            <option value="">اختر الماركة</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
            <option value={OTHER}>أخرى</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="g-model">
            الموديل
          </label>
          {isOtherBrand ? (
            <input id="g-model" name="model" autoComplete="off" className="input" value={otherModel} onChange={(e) => setOtherModel(e.target.value)} placeholder="اكتب الموديل" />
          ) : (
            <select id="g-model" name="model" autoComplete="off" value={slug} disabled={!brand} onChange={(e) => setSlug(e.target.value)}>
              <option value="">{brand ? "اختر الموديل" : "اختر الماركة أول"}</option>
              {models.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.model_ar}
                </option>
              ))}
              {brand && <option value={OTHER}>أخرى</option>}
            </select>
          )}
        </div>
        <div>
          <label className="label" htmlFor="g-year">
            السنة
          </label>
          <select id="g-year" name="year" autoComplete="off" value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="">اختر السنة</option>
            {MODEL_YEARS.map((y) => (
              <option key={y} value={y}>
                {toArabicDigits(y)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {isOtherBrand && (
        <div style={{ marginTop: 10 }}>
          <label className="label" htmlFor="g-other-brand">
            اسم الماركة
          </label>
          <input id="g-other-brand" name="brand" autoComplete="off" className="input" value={otherBrand} onChange={(e) => setOtherBrand(e.target.value)} placeholder="مثل: بيجو" />
        </div>
      )}
      {!isOtherBrand && slug === OTHER && (
        <div style={{ marginTop: 10 }}>
          <label className="label" htmlFor="g-other-model">
            اسم الموديل
          </label>
          <input id="g-other-model" name="model" autoComplete="off" className="input" value={otherModel} onChange={(e) => setOtherModel(e.target.value)} placeholder="اكتب الموديل" />
        </div>
      )}
      <div style={{ marginTop: 10 }}>
        <label className="label" htmlFor="g-plate">
          اللوحة <span style={{ fontWeight: 400, color: "var(--muted)" }}>(اختياري)</span>
        </label>
        <input id="g-plate" name="plate" autoComplete="off" className="input" value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="مثل: ر ن ح ٤٧٢٩" />
      </div>
      {tried && !valid && (
        <p className="form-error" role="alert">
          {!plateOk ? "اكتب اللوحة بحروفها وأرقامها، مثل: ر ن ح ٤٧٢٩." : "اختر الماركة والموديل والسنة."}
        </p>
      )}
      <div className="flex flex-wrap gap-2.5" style={{ marginTop: 14 }}>
        <button type="submit" className="btn btn-primary">
          <Icon name="plus" size={18} />
          احفظ في كراجي
        </button>
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          إلغاء
        </button>
      </div>
    </form>
  );
}

/**
 * كراجي — سياراتك المحفوظة برسمة نوع هيكلها ولوحتها، ومنها تبدأ أي طلب أو حجز. الحالة الفاضية
 * تُعرض من الخادم: «ما أضفت سيارة بعد» وزر «أضف سيارتك».
 */
export function GarageScreen({ vehicles }: { vehicles: VehicleRow[] }) {
  const garage = useGaragedVehicles();
  const requests = useMyRequests();
  const [adding, setAdding] = useState(false);

  if (garage.length === 0 && !adding) {
    return (
      <div className="card empty" style={{ marginTop: 20 }}>
        <span className="box-ic">
          <Icon name="car" size={24} />
        </span>
        <div className="t-disp" style={{ fontSize: 19 }}>
          ما أضفت سيارة بعد
        </div>
        <p>أضف سيارتك مرة وحدة، ونحفظها هنا لكل طلب وحجز بعدها.</p>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} />
          أضف سيارتك
        </button>
      </div>
    );
  }

  const newestFirst = [...garage].reverse();

  return (
    <>
      {adding && (
        <div style={{ marginTop: 20 }}>
          <AddVehicleForm vehicles={vehicles} onDone={() => setAdding(false)} />
        </div>
      )}
      {garage.length > 0 && (
        <ul className="garage-grid">
          {newestFirst.map((v) => {
            const count = requests.filter((r) => r.vehicle_id === v.id).length;
            const hasVin = isCompleteVin(v.vin);
            return (
              <li key={v.id} className="card garage-item">
                <BodyArt body={bodyOf(v, vehicles)} className="garage-art" />
                <div className="flex items-center gap-3">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h2 className="car-name">{vehicleLabel(v)}</h2>
                    {v.trim && <div className="car-sub">{displayTrim(v.trim)}</div>}
                  </div>
                  <KsaPlate plate={v.plate} />
                </div>
                <div className="garage-meta">
                  {hasVin ? <span className="t-data">VIN {groupVin(v.vin)}</span> : <span>بلا رقم هيكل</span>}
                  <span>{requestsWord(count)}</span>
                </div>
                <div className="garage-actions">
                  <Link href={`/parts?vehicle=${v.id}`} className="btn btn-secondary">
                    <Icon name="zap" size={18} />
                    اطلب قطعة لها
                  </Link>
                  <Link href={`/booking?vehicle=${v.id}`} className="btn btn-secondary">
                    <Icon name="calendarCheck" size={18} />
                    احجز موعد
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!adding && (
        <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 16 }} onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} />
          أضف سيارة ثانية
        </button>
      )}
    </>
  );
}
