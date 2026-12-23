"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { replyRuleText } from "@/components/requests/reply-promise";
import { RequestSent } from "@/components/requests/RequestSent";
import { ConsentNote, SubmitLabel, SubmitMessage } from "@/components/requests/SubmitParts";
import { useSubmitRequest } from "@/components/requests/useSubmitRequest";
import { requestVehicleDraft } from "@/components/requests/vehicle-draft";
import { VehicleField, useVehicleChoice } from "@/components/requests/VehicleField";
import { ActionBar } from "@/components/shell/ActionBar";
import { Icon } from "@/components/ui/Icon";
import { GenerationLabel } from "@/components/vehicle/VehiclePicker";
import { KEY_SET_LINE, KEY_SET_UNKNOWN, keySetsOf, type KeySetType } from "@/lib/data/keys";
import type { DeadlineSettings } from "@/lib/domain/deadlines";
import type { SentRequest } from "@/lib/validation/requests";
import { garagedGeneration, type VehicleCatalog } from "@/lib/vehicle-choice";
import { KeySetArt } from "./KeySetArt";

/** طقم في بطاقته — يُجهَّز على الخادم من key_sets وجدول الأسعار (السعر والضمان نصاً) */
export interface KeySetOption {
  id: string;
  generation_id: string;
  key_type: KeySetType;
  name: string;
  /** المصطلح الآخر: «مفتاح ذكي» أو «مفتاح بريموت» */
  also: string;
  image_url: string | null;
  /** المبلغ من جدول القائد، أو «السعر بعد التأكيد» ما دام فارغاً */
  price: string;
  /** «شامل الضريبة» مع المبلغ ما دام التسجيل سارياً، وإلا null */
  priceNote?: string | null;
  /** سطر الضمان حين تُعبّأ مدته، وإلا null فلا يظهر */
  warranty: string | null;
}

/** ما يختاره العميل حين لا يعرف جيل سيارته أو نوع مفتاحها */
const UNKNOWN = "unknown";

const SENT_SAY = "يوصلك على واتساب التأكيد والمبلغ، كامل أو عربون، ورابط الدفع. وطلبك في «طلباتي» بحالة «تحت المراجعة».";

/** صورة الطقم، أو رسمه التوضيحي وعليه «صورة توضيحية» ما دامت الصورة فارغة. زخرفية: الاسم بجانبها. */
function KeySetMedia({ set }: { set: Pick<KeySetOption, "key_type" | "image_url"> }) {
  if (!set.image_url) {
    return (
      <span className="kset-media">
        <KeySetArt type={set.key_type} />
        <span className="kset-cap" aria-hidden="true">
          صورة توضيحية
        </span>
      </span>
    );
  }
  return (
    <span className="kset-media kset-photo">
      {/* صورة يرفعها المالك من لوحة التحكم (رابط خارجي)، فتُعرض كما هي بلا معالجة الخادم */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={set.image_url} alt="" loading="lazy" decoding="async" />
    </span>
  );
}

/** أسطر البطاقة: الاسم ومصطلحه، «مفتاحان مع البرمجة»، والسعر (ومعه «شامل الضريبة» إن لزم)، والضمان إن عُبّئ */
function KeySetLines({ set }: { set: Pick<KeySetOption, "name" | "also" | "price" | "priceNote" | "warranty"> }) {
  return (
    <span className="kset-text">
      <span className="kset-name">{set.name}</span>
      <span className="kset-also">{set.also}</span>
      <span className="kset-line">{KEY_SET_LINE}</span>
      <span className="kset-price">
        {set.price}
        {set.priceNote && <span className="kset-vat"> {set.priceNote}</span>}
      </span>
      {set.warranty && <span className="kset-line">{set.warranty}</span>}
    </span>
  );
}

/** نافذة تكبير صورة الطقم — dialog أصلية: Escape والضغط خارج الصورة يغلقانها */
function KeySetZoom({ set, onClose }: { set: Pick<KeySetOption, "name" | "image_url"> | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (set && !el.open) el.showModal();
    if (!set && el.open) el.close();
  }, [set]);

  return (
    <dialog
      ref={ref}
      className="kset-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="kset-dialog-hd">
        <h2 id={titleId} className="kset-dialog-title">
          {set?.name}
        </h2>
        <button type="button" className="icon-btn" aria-label="إغلاق" onClick={onClose}>
          <Icon name="x" size={18} />
        </button>
      </div>
      {set?.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="kset-dialog-img" src={set.image_url} alt={`صورة ${set.name}`} />
      )}
    </dialog>
  );
}

/**
 * متجر المفاتيح (برومت v2.0، القسم 6): يبدأ بالسيارة وينتهي بطقم مفاتيحها. السيارة بالمنتقي
 * الموحد (ومن كراجي مباشرة مع «تغيير»)، ثم بطاقة لكل طقم من أطقم جيلها: صورته أو رسمه
 * التوضيحي، واسمه، و«مفتاحان مع البرمجة»، وسعره من جدول القائد (أو «السعر بعد التأكيد»)، ومعها
 * «ما أعرف، حددوه لي». الجيل بلا أطقم (أو السيارة التي لا يُعرف جيلها) بطاقة واحدة «نحدد طقم سيارتك
 * ونأكده لك». «اطلب الطقم» يطلب الدخول ثم يكتب الطلب في القاعدة «تحت المراجعة» بمعرّف إرسال فريد،
 * والسعر يعيد الخادم حسابه. الاستلام واحد: برمجة في المركز.
 *
 * قبل اختيار السيارة — وبدون JavaScript — تظهر أنواع الأطقم العامة (generic) للقراءة فقط.
 */
export function KeysStore({
  sets,
  generic,
  priceNote,
  catalog,
  deadlines,
  children,
}: {
  sets: KeySetOption[];
  /** نوعا الطقم العامان: يظهران قبل معرفة السيارة */
  generic: Omit<KeySetOption, "id" | "generation_id">[];
  /** سطر السعر للبطاقة الواحدة «نحدد طقم سيارتك» */
  priceNote: string;
  catalog: VehicleCatalog;
  /** إعدادات المهل: موعد الرد الفعلي بعد الإرسال، والقاعدة العامة قبله */
  deadlines: DeadlineSettings;
  /** ما يظهر بين البطاقات والملاحظات (أسئلة الصفحة) */
  children?: ReactNode;
}) {
  const choice = useVehicleChoice(catalog);
  const { garage, draft, chosen } = choice;
  const { submit: send, sending, error: sendError, dialog, reset } = useSubmitRequest();

  const [genPick, setGenPick] = useState<{
    vehicle: string;
    value: string;
  } | null>(null);
  const [setPick, setSetPick] = useState<{
    scope: string;
    value: string;
  } | null>(null);
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<SentRequest | null>(null);
  const [round, setRound] = useState(0);
  const [zoom, setZoom] = useState<KeySetOption | null>(null);
  const setsTitleRef = useRef<HTMLHeadingElement>(null);

  // سيارة كراجي التي تطابق سنتها جيلين: نسأل عن الجيل بدل أن نجزم
  const garageId = draft.mode.kind === "garage" ? draft.mode.id : null;
  const garaged = garageId ? (garage.find((v) => v.id === garageId) ?? null) : null;
  const candidates = garaged && !chosen?.generation_id ? garagedGeneration(garaged, catalog.generations).candidates : [];
  const asksGeneration = candidates.length > 1;
  const vehicleKey = chosen ? `${chosen.vehicle_id ?? ""}|${chosen.vehicle_slug ?? ""}|${chosen.vehicle_label}` : "";
  const pickedGen = asksGeneration && genPick?.vehicle === vehicleKey ? genPick.value : null;
  const generationId = chosen?.generation_id ?? (pickedGen && pickedGen !== UNKNOWN ? pickedGen : null);
  const generationSettled = !asksGeneration || pickedGen !== null;

  const own = chosen && generationSettled ? keySetsOf(sets, generationId) : [];
  const scope = `${vehicleKey}|${generationId ?? ""}`;
  // طقم واحد للجيل يُختار تلقائياً، وأكثر يختار العميل بينها
  const picked = setPick?.scope === scope ? setPick.value : own.length === 1 ? own[0].id : null;
  const pickedSet = own.find((s) => s.id === picked) ?? null;
  const single = Boolean(chosen) && generationSettled && own.length === 0;
  const ready = Boolean(chosen) && generationSettled && (single || picked !== null);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!chosen || !ready) return;
    send(() => {
      const { vehicle, garage: record } = requestVehicleDraft(choice.remember() ?? chosen);
      return {
        kind: "keys",
        // الطقم المختار، أو بلا طقم: الجيل بلا أطقم مسجلة (none)، أو «ما أعرف، حددوه لي» (unsure)
        key_set: pickedSet ? pickedSet.id : null,
        unknown: pickedSet ? null : single ? "none" : "unsure",
        // سيارة كراجي التي اختار العميل جيلها هنا: الجيل المختار يُرسل معها
        vehicle: { ...vehicle, generation_id: vehicle.generation_id ?? generationId },
        garage: record,
        notes: notes.trim(),
      };
    }, setSent);
  }

  if (sent) {
    return (
      <div className="page narrow" style={{ paddingTop: 20 }}>
        <RequestSent
          request={sent}
          deadlines={deadlines}
          say={SENT_SAY}
          anotherLabel="اطلب طقم لسيارة ثانية"
          onAnother={() => {
            reset();
            setSent(null);
            setSetPick(null);
            setGenPick(null);
            setNotes("");
            setTried(false);
            setRound((n) => n + 1);
          }}
        />
      </div>
    );
  }

  return (
    <>
      <form id="keys-form" className="page narrow" onSubmit={submit} noValidate aria-label="طلب طقم مفاتيح">
        <div className="form-block">
          <VehicleField
            key={round}
            catalog={catalog}
            choice={choice}
            legend="سيارتك"
            startOpen={round > 0}
            chipHint="نعرض لك أطقم مفاتيحها تحت"
            notListedNote="اطلب ونحدد طقم سيارتك ونأكده لك"
          />
          {tried && !chosen && (
            <p className="form-error" role="alert">
              اختر سيارتك أو اكتبها.
            </p>
          )}
        </div>

        {chosen && asksGeneration && (
          <div className="form-block">
            <p id="keys-gen-title" className="label">
              أي جيل سيارتك؟
            </p>
            <div className="vbtn-grid" role="group" aria-labelledby="keys-gen-title">
              {candidates.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="vbtn vbtn-num"
                  aria-pressed={pickedGen === g.id}
                  onClick={() => {
                    setGenPick({ vehicle: vehicleKey, value: g.id });
                    requestAnimationFrame(() => setsTitleRef.current?.focus({ preventScroll: true }));
                  }}
                >
                  <GenerationLabel label={g.label} />
                </button>
              ))}
              <button type="button" className="vbtn" aria-pressed={pickedGen === UNKNOWN} onClick={() => setGenPick({ vehicle: vehicleKey, value: UNKNOWN })}>
                ما أعرف
              </button>
            </div>
            <p className="hint">سنة سيارتك فيها جيلان، ولكل جيل أطقمه.</p>
            {tried && !generationSettled && (
              <p className="form-error" role="alert">
                اختر جيل سيارتك، أو «ما أعرف».
              </p>
            )}
          </div>
        )}

        {!chosen ? (
          <section className="form-block" aria-labelledby="keys-sets-title">
            <h2 id="keys-sets-title" className="sec-title">
              أنواع الأطقم
            </h2>
            <p className="hint">اختر سيارتك ونعرض لك أطقم مفاتيحها.</p>
            <ul className="kset-grid">
              {generic.map((g) => (
                <li key={g.key_type} className="card kset kset-static">
                  <KeySetMedia set={g} />
                  <KeySetLines set={g} />
                </li>
              ))}
            </ul>
          </section>
        ) : !generationSettled ? null : single ? (
          <section className="form-block" aria-labelledby="keys-sets-title">
            <h2 id="keys-sets-title" ref={setsTitleRef} tabIndex={-1} className="sec-title">
              طقم {chosen.vehicle_label}
            </h2>
            <div className="card kset-pending">
              <span className="tile-ic">
                <Icon name="key" size={22} strokeWidth={1.75} />
              </span>
              <div>
                <p className="kset-name">{KEY_SET_UNKNOWN.title}</p>
                <p className="kset-line">{KEY_SET_LINE}</p>
                <p className="kset-price">{priceNote}</p>
              </div>
            </div>
          </section>
        ) : (
          <div className="form-block">
            <fieldset className="choice-set kset-set">
              <legend>
                <h2 id="keys-sets-title" ref={setsTitleRef} tabIndex={-1} className="sec-title">
                  أطقم {chosen.vehicle_label}
                </h2>
              </legend>
              <div className="kset-grid">
                {own.map((s) => (
                  <div key={s.id} className="kset-cell">
                    <label className="choice-opt kset-opt">
                      <input type="radio" className="sr-only" name="key_set" value={s.id} checked={picked === s.id} onChange={() => setSetPick({ scope, value: s.id })} />
                      <span className="choice-face kset">
                        <KeySetMedia set={s} />
                        <KeySetLines set={s} />
                      </span>
                    </label>
                    {/* خارج بطاقة الاختيار: التكبير لا يغيّر الطقم المختار ولا يدخل في اسمه */}
                    {s.image_url && (
                      <button type="button" className="kset-zoom" aria-label={`كبّر صورة ${s.name}`} onClick={() => setZoom(s)}>
                        <Icon name="zoomIn" size={18} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <label className="choice-opt kset-unknown">
                <input
                  type="radio"
                  className="sr-only"
                  name="key_set"
                  value={UNKNOWN}
                  checked={picked === UNKNOWN}
                  onChange={() => setSetPick({ scope, value: UNKNOWN })}
                />
                <span className="choice-face">
                  <span className="choice-label">{KEY_SET_UNKNOWN.option}</span> <span className="choice-hint">{KEY_SET_UNKNOWN.hint}</span>
                </span>
              </label>
              {tried && picked === null && (
                <p className="form-error" role="alert">
                  اختر الطقم، أو «{KEY_SET_UNKNOWN.option}».
                </p>
              )}
            </fieldset>
          </div>
        )}

        {children}

        <div className="form-block">
          <label className="label" htmlFor="keys-notes">
            ملاحظات <span style={{ fontWeight: 400, color: "var(--muted)" }}>(اختياري)</span>
          </label>
          <textarea
            id="keys-notes"
            name="notes"
            autoComplete="off"
            className="textarea"
            rows={3}
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثل: ضاع المفتاح الوحيد، أو أبي طقم احتياط"
          />
        </div>

        <div className="memo">
          <b>ما تدفع شي الحين.</b> طلبك يوصلنا «تحت المراجعة»، ويوصلك على واتساب التأكيد والمبلغ ورابط الدفع. {replyRuleText(deadlines)}. والبرمجة في المركز.
        </div>
        <ConsentNote />
      </form>

      <ActionBar>
        <SubmitMessage error={sendError} />
        <button type="submit" form="keys-form" className="btn btn-primary btn-lg" aria-disabled={!ready || sending} aria-busy={sending || undefined}>
          <Icon name="key" size={20} />
          <SubmitLabel sending={sending}>اطلب الطقم</SubmitLabel>
        </button>
      </ActionBar>
      <KeySetZoom set={zoom} onClose={() => setZoom(null)} />
      {dialog}
    </>
  );
}
