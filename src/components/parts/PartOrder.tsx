"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLoginGate } from "@/components/auth/LoginDialog";
import { RequestSent } from "@/components/requests/RequestSent";
import { VehicleField, useVehicleChoice } from "@/components/requests/VehicleField";
import { ActionBar } from "@/components/shell/ActionBar";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";
import { CITIES } from "@/lib/city-catalog";
import type { GradeKey } from "@/lib/data/grades";
import { createRequest } from "@/lib/demo/requests";
import type { RequestRow } from "@/lib/demo/types";
import { dayRangeWord } from "@/lib/format";
import { offerPromise } from "@/lib/part-promise";
import type { PromiseMode } from "@/lib/promise-engine";
import { requestVehicle, type VehicleCatalog } from "@/lib/vehicle-choice";

/** جودة في صفحة القطعة بأسطرها الثلاثة — تُجهَّز على الخادم من part_offers وwarranty_rules */
export interface GradeOption {
  key: GradeKey;
  name: string;
  /** المبلغ، أو «السعر بعد التأكيد» ما دام فارغاً */
  price: string;
  warranty: string;
  availability: string;
  /** true = نوفرها بالطلب · false = غير متوفرة حالياً · null = يتأكد مع السعر */
  available: boolean | null;
}

const CENTER_CITY = CITIES.find((c) => c.n === CENTER.city) ?? CITIES[0];

/** تلميح طريقة الاستلام: المدى بالأيام من بيانات التوريد، بلا اسم المدينة */
function pickupHint(daysMin: number, daysMax: number): string {
  return `نفس اليوم إذا القطعة متوفرة، أو خلال ${dayRangeWord(daysMin, daysMax)}، ونأكدها لك في رسالة التأكيد`;
}

const SENT_SAY = "خلال 12 ساعة كحد أقصى يوصلك على واتساب التأكيد والسعر والمبلغ، كامل أو عربون، ورابط الدفع.";

/**
 * طلب القطعة من صفحتها: سيارتك (شريحة من كراجي، وتغييرها يفتح المنتقي الموحد)، ثم «وكالة»
 * و«درجة أولى» جنب بعض وفي كل واحدة ثلاثة أسطر (السعر، الضمان، التوفر)، ثم طريقة الاستلام
 * والملاحظات. «أرسل الطلب» يطلب الدخول ثم ينشئ طلباً «تحت المراجعة».
 */
export function PartOrder({ part, options, catalog }: { part: { key: string; name: string }; options: GradeOption[]; catalog: VehicleCatalog }) {
  const router = useRouter();
  const choice = useVehicleChoice(catalog);
  const { hydrated, chosen } = choice;
  const { requireLogin, dialog } = useLoginGate();

  const firstAvailable = options.find((o) => o.available !== false) ?? options[0];
  const [grade, setGrade] = useState<GradeKey>(firstAvailable?.key ?? "agency");
  const [mode, setMode] = useState<PromiseMode>("fit");
  const [cityName, setCityName] = useState(CENTER_CITY.n);
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<RequestRow | null>(null);

  const city = CITIES.find((c) => c.n === cityName) ?? CENTER_CITY;
  const promise = offerPromise(null, mode === "fit" ? CENTER_CITY : city, mode);
  const fitPromise = offerPromise(null, CENTER_CITY, "fit");
  const shipPromise = offerPromise(null, city, "ship");
  const gradeName = options.find((o) => o.key === grade)?.name ?? "";
  const ready = chosen !== null;

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!chosen) return;
    requireLogin(async (user) => {
      const row = await createRequest({
        kind: "part",
        customer_name: user.name,
        customer_phone: user.phone,
        ...requestVehicle(choice.remember() ?? chosen),
        service_key: part.key,
        service_label: part.name,
        slot_date: null,
        slot_time: null,
        notes: notes.trim(),
        details: [
          { label: "الجودة", value: gradeName },
          {
            label: "طريقة الاستلام",
            value: mode === "fit" ? `تركيب في مركز ${CENTER.city}` : `توصيل إلى ${city.n}`,
          },
          {
            label: "الوعد",
            value: `خلال ${dayRangeWord(promise.daysMin, promise.days)} من الدفع`,
          },
        ],
        promise_days_min: promise.daysMin,
        promise_days_max: promise.days,
      });
      setSent(row);
    });
  }

  if (sent) {
    return (
      <div style={{ paddingTop: 20 }}>
        <RequestSent request={sent} say={SENT_SAY} anotherLabel="اطلب قطعة ثانية" onAnother={() => router.push("/parts")} />
      </div>
    );
  }

  return (
    <>
      <form id="part-form" onSubmit={submit} noValidate aria-label={`طلب ${part.name}`}>
        <div className="form-block">
          {hydrated && (
            <VehicleField
              catalog={catalog}
              choice={choice}
              legend="سيارتك"
              chipHint="التوافق مع سيارتك يتأكد في رسالة التأكيد"
              notListedNote="اطلب ونأكد لك التوفر خلال 12 ساعة"
            />
          )}
          {tried && !ready && (
            <p className="form-error" role="alert">
              اختر سيارتك عشان نأكد التوافق.
            </p>
          )}
        </div>

        <div className="form-block">
          <fieldset className="choice-set grade-pair">
            <legend className="label">الجودة</legend>
            <div className="grade-pair-row">
              {options.map((o) => (
                <label key={o.key} className={`choice-opt${o.available === false ? " is-disabled" : ""}`}>
                  <input
                    type="radio"
                    className="sr-only"
                    name="grade"
                    value={o.key}
                    checked={grade === o.key}
                    disabled={o.available === false}
                    onChange={() => setGrade(o.key)}
                  />
                  <span className="choice-face grade-face">
                    <span className="choice-label">{o.name}</span>
                    <span className="grade-line">
                      <span className="grade-k">السعر</span> <span className="grade-v">{o.price}</span>
                    </span>
                    <span className="grade-line">
                      <span className="grade-k">الضمان</span> <span className="grade-v">{o.warranty}</span>
                    </span>
                    <span className="grade-line">
                      <span className="grade-k">التوفر</span>{" "}
                      <span className={`grade-v${o.available === true ? " is-ok" : o.available === false ? " is-out" : ""}`}>{o.availability}</span>
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="form-block">
          <Choice<PromiseMode>
            legend="طريقة الاستلام"
            name="pickup"
            value={mode}
            onChange={setMode}
            variant="cards"
            options={[
              {
                value: "fit",
                label: `تركيب في مركز ${CENTER.city}`,
                hint: pickupHint(fitPromise.daysMin, fitPromise.days),
              },
              {
                value: "ship",
                label: "توصيل إلى مدينتك",
                hint: pickupHint(shipPromise.daysMin, shipPromise.days),
              },
            ]}
          />
          {mode === "ship" && (
            <div style={{ marginTop: 10 }}>
              <label className="label" htmlFor="part-city">
                المدينة
              </label>
              <select id="part-city" name="city" autoComplete="off" value={cityName} onChange={(e) => setCityName(e.target.value)}>
                {CITIES.map((c) => (
                  <option key={c.n} value={c.n}>
                    {c.n}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="form-block">
          <label className="label" htmlFor="part-notes">
            ملاحظات <span style={{ fontWeight: 400, color: "var(--muted)" }}>(اختياري)</span>
          </label>
          <textarea
            id="part-notes"
            name="notes"
            autoComplete="off"
            className="textarea"
            rows={3}
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثل: السيارة تطفي فجأة، أو فيه طقطقة من قدام"
          />
        </div>

        <div className="memo">
          <b>ما تدفع شي الحين.</b> نأكد التوفر والسعر بجودة {gradeName}، ويوصلك على واتساب خلال 12 ساعة كحد أقصى التأكيد والمبلغ ورابط الدفع. والوعد يبدأ من لحظة الدفع.
        </div>
      </form>
      <ActionBar>
        <button type="submit" form="part-form" className="btn btn-primary btn-lg" aria-disabled={!ready}>
          <Icon name="send" size={20} />
          أرسل الطلب
        </button>
      </ActionBar>
      {dialog}
    </>
  );
}
