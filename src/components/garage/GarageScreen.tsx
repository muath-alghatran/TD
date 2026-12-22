"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { BodyArt } from "@/components/vehicle/BodyArt";
import { VehiclePicker, type PickerValue } from "@/components/vehicle/VehiclePicker";
import type { BodyType, VehicleRow } from "@/lib/data/vehicles";
import { loadGarageData, type GarageData, type GarageDocument } from "@/lib/actions/garage";
import { formatFullDate, toLatinDigits } from "@/lib/format";
import { displayTrim, saveVehicleToGarage, vehicleLabel, type GaragedVehicle } from "@/lib/garage";
import { useGaragedVehicles } from "@/lib/local-store";
import { parseSaudiPlate } from "@/lib/saudi-plate";
import { EMPTY_VEHICLE, garageRecordOf, isModelYear, type VehicleCatalog } from "@/lib/vehicle-choice";
import { groupVin, isCompleteVin } from "@/lib/vin";
import { KsaPlate } from "./KsaPlate";

function requestsWord(n: number): string {
  if (n === 0) return "لا طلبات بعد";
  if (n === 1) return "طلب واحد";
  if (n === 2) return "طلبان";
  if (n <= 10) return `${n} طلبات`;
  return `${n} طلباً`;
}

/** نوع هيكل سيارة كراجي: المحفوظ معها، أو من جدول السيارات بالماركة والموديل، أو سيدان متوسطة */
function bodyOf(v: GaragedVehicle, vehicles: readonly VehicleRow[]): BodyType {
  if (v.body) return v.body;
  const row = vehicles.find((r) => r.slug === v.slug) ?? vehicles.find((r) => r.brand_ar === v.make && r.model_ar === v.model);
  return row?.body ?? "sedan-mid";
}

/**
 * إضافة سيارة بمنتقي السيارة الموحد: ماركة ثم موديل ثم جيل (أو السنة للموديل بلا أجيال مسجلة)،
 * و«سيارتك مو في القائمة؟» بكتابة الماركة والموديل والسنة. اللوحة اختيارية.
 */
function AddVehicleForm({ catalog, onDone }: { catalog: VehicleCatalog; onDone: () => void }) {
  const [value, setValue] = useState<PickerValue>({ brand: "", slug: "", generationId: "", year: "" });
  const [other, setOther] = useState(false);
  const [otherMake, setOtherMake] = useState("");
  const [otherModel, setOtherModel] = useState("");
  const [otherYear, setOtherYear] = useState("");
  const [plate, setPlate] = useState("");
  const [tried, setTried] = useState(false);

  const plateOk = !plate.trim() || parseSaudiPlate(plate) !== null;
  const plateText = plate.trim() || "—";
  const year = Number(toLatinDigits(otherYear).trim());
  const record = other
    ? otherMake.trim() && otherModel.trim() && isModelYear(year)
      ? { make: otherMake.trim(), model: otherModel.trim(), year, trim: "", vin: "", plate: plateText }
      : null
    : garageRecordOf({ ...EMPTY_VEHICLE, ...value }, catalog, plateText);
  const valid = Boolean(record && plateOk);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!record || !plateOk) return;
    saveVehicleToGarage(record);
    onDone();
  }

  return (
    <form className="card garage-add" onSubmit={submit} noValidate aria-labelledby="add-title">
      <h2 id="add-title" className="t-disp" style={{ fontSize: 18 }}>
        أضف سيارتك
      </h2>
      {other ? (
        <>
          <div className="vehicle-selects">
            <div>
              <label className="label" htmlFor="g-other-brand">
                الماركة
              </label>
              <input id="g-other-brand" name="brand" autoComplete="off" className="input" value={otherMake} onChange={(e) => setOtherMake(e.target.value)} placeholder="مثل: بيجو" />
            </div>
            <div>
              <label className="label" htmlFor="g-other-model">
                الموديل
              </label>
              <input id="g-other-model" name="model" autoComplete="off" className="input" value={otherModel} onChange={(e) => setOtherModel(e.target.value)} placeholder="مثل: 3008" />
            </div>
            <div>
              <label className="label" htmlFor="g-other-year">
                سنة الصنع
              </label>
              <input
                id="g-other-year"
                name="year"
                autoComplete="off"
                className="input ltr-input"
                inputMode="numeric"
                maxLength={4}
                value={otherYear}
                onChange={(e) => setOtherYear(e.target.value)}
                placeholder="مثل: 2021"
              />
            </div>
          </div>
          <button type="button" className="vpick-more" onClick={() => setOther(false)}>
            اختر من القائمة
          </button>
        </>
      ) : (
        <VehiclePicker catalog={catalog} value={value} onChange={setValue} onNotListed={() => setOther(true)} />
      )}
      <div style={{ marginTop: 14 }}>
        <label className="label" htmlFor="g-plate">
          اللوحة <span style={{ fontWeight: 400, color: "var(--muted)" }}>(اختياري)</span>
        </label>
        <input id="g-plate" name="plate" autoComplete="off" className="input" value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="مثل: ر ن ح 4729" />
      </div>
      {tried && !valid && (
        <p className="form-error" role="alert">
          {!plateOk ? "اكتب اللوحة بحروفها وأرقامها، مثل: ر ن ح 4729." : other ? "اكتب الماركة والموديل وسنة الصنع." : "اختر الماركة والموديل والجيل."}
        </p>
      )}
      <div className="flex flex-wrap gap-2.5" style={{ marginTop: 14 }}>
        <button type="submit" className="btn btn-primary" aria-disabled={!valid}>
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

/** وثائق صيانة السيارة بالتاريخ، الأحدث أولاً — لا تُرسم إن لم تكن للسيارة وثيقة */
function VehicleDocuments({ documents, labelledBy }: { documents: GarageDocument[]; labelledBy: string }) {
  if (documents.length === 0) return null;
  return (
    <div className="garage-docs">
      <h3 id={labelledBy} className="garage-docs-h">
        وثائق الصيانة
      </h3>
      <ul aria-labelledby={labelledBy}>
        {documents.map((d) => (
          <li key={d.id}>
            <Link href={`/orders/${encodeURIComponent(d.request_id)}/document`} className="garage-doc">
              <span className="garage-doc-main">
                <span className="garage-doc-what">{d.services.join("، ")}</span>
                <span className="garage-doc-meta">
                  <span>{formatFullDate(new Date(`${d.issued_at}T12:00:00+03:00`))}</span>
                  <bdi dir="ltr" className="t-data">
                    {d.number}
                  </bdi>
                </span>
              </span>
              <Icon name="chevronLeft" size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * كراجي — سياراتك المحفوظة برسمة نوع هيكلها ولوحتها، ومنها تبدأ أي طلب أو حجز. الحالة الفاضية
 * تُعرض من الخادم: «ما أضفت سيارة بعد» وزر «أضف سيارتك».
 */
export function GarageScreen({ catalog }: { catalog: VehicleCatalog }) {
  const vehicles = catalog.vehicles;
  const garage = useGaragedVehicles();
  const [adding, setAdding] = useState(false);
  // طلبات العميل الداخل ووثائقه من القاعدة. الزائر null: سياراته على جهازه بلا طلبات
  const [data, setData] = useState<GarageData | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let live = true;
    void loadGarageData().then((d) => {
      if (!live) return;
      setData(d);
      setLoaded(true);
    });
    return () => {
      live = false;
    };
  }, []);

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
          <AddVehicleForm catalog={catalog} onDone={() => setAdding(false)} />
        </div>
      )}
      {garage.length > 0 && (
        <ul className="garage-grid">
          {newestFirst.map((v) => {
            const count = data?.counts[v.id] ?? 0;
            const carDocuments = data?.documents[v.id] ?? [];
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
                  {/* العدّاد يحجز مكانه حتى تصل الطلبات، فلا يقفز السطر */}
                  <span>{loaded ? requestsWord(count) : "\u00A0"}</span>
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
                <VehicleDocuments documents={carDocuments} labelledBy={`docs-${v.id}`} />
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
