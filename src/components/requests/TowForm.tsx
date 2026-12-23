"use client";

import { useState, type FormEvent } from "react";
import { ActionBar } from "@/components/shell/ActionBar";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";
import type { DeadlineSettings } from "@/lib/domain/deadlines";
import type { SentRequest } from "@/lib/validation/requests";
import type { VehicleCatalog } from "@/lib/vehicle-choice";
import { PRICE_PENDING_TEXT } from "./price-text";
import { replyRuleText } from "./reply-promise";
import { RequestSent } from "./RequestSent";
import { ConsentNote, SubmitLabel, SubmitMessage } from "./SubmitParts";
import { TOW_REASONS, type TowReason } from "./texts";
import { useSubmitRequest } from "./useSubmitRequest";
import { requestVehicleDraft } from "./vehicle-draft";
import { VehicleField, useVehicleChoice } from "./VehicleField";

type GeoState = "idle" | "busy" | "ok" | "error";

/** شريحة مسافة من جدول القائد (الإعداد tow_bands) بقيمتها نصاً — تُجهَّز على الخادم */
export interface TowBandOption {
  key: string;
  label: string;
  scope: "inside" | "outside";
  /** المبلغ من جدول الأسعار، أو «السعر بعد التأكيد» */
  price: string;
  /** «شامل الضريبة» مع المبلغ ما دام التسجيل سارياً، وإلا null */
  priceNote: string | null;
}

/** خيار من لا يعرف المسافة: السطحة تُسعَّر لهذا الطلب بعد الاعتماد */
const UNKNOWN_BAND = "unknown";
const NO_BANDS: readonly TowBandOption[] = [];
const NOTES_MAX = 300;
const LOCATION_MAX = 200;

const SCOPES: readonly { key: TowBandOption["scope"]; name: string }[] = [
  { key: "inside", name: `داخل ${CENTER.city}` },
  { key: "outside", name: `خارج ${CENTER.city}` },
];

const SENT_SAY = "نتواصل معك على واتساب لترتيب السطحة. وتتابع طلبك من «طلباتي».";

/**
 * طلب سطحة — نطاقها (towScope) وسياستها (towPolicy) نصّان من جدول site: النطاق يذكر التخصصين وما لا
 * تشمله، والسياسة نصف قيمتها على المركز بعد قبول عرض السعر والنصف الثاني في الفاتورة. قيمة السطحة من
 * شرائح المسافة التي يضعها القائد (bands) بأسعارها: العميل يختار مسافته أو «ما أعرف المسافة»، وبلا
 * شرائح «السعر بعد التأكيد». الموقع (حالي أو مكتوب) والسبب بضغطة والسيارة، و«أرسل طلب السطحة» يطلب
 * الدخول ثم يكتب الطلب في القاعدة «تحت المراجعة» بمعرّف إرسال فريد، والسعر يعيد الخادم حسابه.
 */
export function TowForm({
  catalog,
  towPolicy,
  towScope,
  deadlines,
  bands = NO_BANDS,
}: {
  catalog: VehicleCatalog;
  towPolicy: string;
  towScope: string;
  /** إعدادات المهل: موعد الرد الفعلي بعد الإرسال، والقاعدة العامة قبله */
  deadlines: DeadlineSettings;
  /** شرائح المسافة بقيمها، مرتبة: داخل المدينة ثم خارجها */
  bands?: readonly TowBandOption[];
}) {
  const choice = useVehicleChoice(catalog);
  const { chosen } = choice;
  const { submit: send, sending, error: sendError, dialog } = useSubmitRequest();

  const [reason, setReason] = useState<TowReason | null>(null);
  const [locationText, setLocationText] = useState("");
  const [mapLink, setMapLink] = useState<string | null>(null);
  const [geo, setGeo] = useState<GeoState>("idle");
  const [band, setBand] = useState<string>(UNKNOWN_BAND);
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<SentRequest | null>(null);

  const hasLocation = Boolean(mapLink || locationText.trim());
  const valid = Boolean(chosen && hasLocation && reason);

  function locate() {
    if (!("geolocation" in navigator)) {
      setGeo("error");
      return;
    }
    setGeo("busy");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setMapLink(`https://maps.google.com/?q=${latitude.toFixed(6)},${longitude.toFixed(6)}`);
        setGeo("ok");
      },
      () => setGeo("error"),
      { enableHighAccuracy: true, timeout: 12_000 },
    );
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!valid || !chosen || !reason) return;
    send(
      () => ({
        kind: "tow",
        reason,
        location: locationText.trim(),
        map_link: mapLink,
        band: band === UNKNOWN_BAND ? null : band,
        ...requestVehicleDraft(choice.remember() ?? chosen),
        notes: notes.trim(),
      }),
      setSent,
    );
  }

  if (sent) {
    return (
      <div className="page narrow" style={{ paddingTop: 20 }}>
        <RequestSent request={sent} deadlines={deadlines} say={SENT_SAY} />
      </div>
    );
  }

  return (
    <>
      <form id="tow-form" className="page narrow" onSubmit={submit} noValidate>
        <div className="tow-head" style={{ marginTop: 20 }}>
          <Icon name="truck" size={24} />
          <div>
            <p className="tow-say">{CENTER.towOffer}</p>
            <p className="tow-scope">{towScope}.</p>
          </div>
        </div>

        <ol className="steps" style={{ marginTop: 16 }}>
          <li>نرسل السطحة إلى موقعك وتنقل سيارتك إلى المركز.</li>
          <li>نفحص السيارة ونرسل لك عرض السعر مفصّلًا قبل أي عمل.</li>
          <li>{towPolicy}.</li>
        </ol>

        <div className="form-block">
          <Choice<TowReason>
            legend="وش صار للسيارة؟"
            name="reason"
            variant="split"
            value={reason}
            onChange={setReason}
            options={TOW_REASONS.map((r) => ({ value: r, label: r }))}
          />
          {tried && !reason && (
            <p className="form-error" role="alert">
              اختر وش صار للسيارة.
            </p>
          )}
        </div>

        <div className="form-block">
          <span className="label">موقعك</span>
          <button type="button" className="btn btn-secondary btn-block" onClick={locate} disabled={geo === "busy"}>
            <Icon name="locate" size={18} />
            {geo === "busy" ? "جارٍ تحديد موقعك…" : geo === "ok" ? "حُدّد موقعك — اضغط للتحديث" : "استخدم موقعي الحالي"}
          </button>
          {geo === "ok" && mapLink && (
            <p className="hint" role="status">
              <Icon name="check" size={13} className="inline" /> نرسل موقعك على الخريطة مع الطلب.
            </p>
          )}
          {geo === "error" && (
            <p className="hint" role="status">
              ما قدرنا نحدد موقعك. اكتب الحي أو وصف المكان تحت.
            </p>
          )}
          <input
            name="location"
            className="input"
            style={{ marginTop: 8 }}
            maxLength={LOCATION_MAX}
            value={locationText}
            onChange={(e) => setLocationText(e.target.value)}
            placeholder="الحي أو وصف المكان — مثل: حي النقرة، قرب محطة…"
            aria-label="الحي أو وصف المكان"
            autoComplete="street-address"
          />
          {tried && !hasLocation && (
            <p className="form-error" role="alert">
              حدّد موقعك أو اكتبه.
            </p>
          )}
        </div>

        {bands.length > 0 ? (
          <div className="form-block">
            {/* مجموعة راديو واحدة بقسمين: الأسهم تنقل بين كل الشرائح، والقيمة بجانب كل مسافة */}
            <fieldset className="choice-set choice-cards tow-bands">
              <legend className="label">قيمة السطحة حسب المسافة</legend>
              {SCOPES.map((scope) => {
                const rows = bands.filter((b) => b.scope === scope.key);
                if (rows.length === 0) return null;
                return (
                  <div key={scope.key} className="tow-band-group">
                    <p className="tow-band-scope">{scope.name}</p>
                    <div className="choice-row">
                      {rows.map((b) => (
                        <label key={b.key} className="choice-opt">
                          <input type="radio" className="sr-only" name="band" value={b.key} checked={band === b.key} onChange={() => setBand(b.key)} />
                          <span className="choice-face tow-band">
                            <span className="choice-label">{b.label}</span>{" "}
                            <span className="tow-band-price">
                              {b.price}
                              {b.priceNote && <span className="tow-band-vat"> {b.priceNote}</span>}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
              <div className="choice-row tow-band-group">
                <label className="choice-opt">
                  <input type="radio" className="sr-only" name="band" value={UNKNOWN_BAND} checked={band === UNKNOWN_BAND} onChange={() => setBand(UNKNOWN_BAND)} />
                  <span className="choice-face">
                    <span className="choice-label">ما أعرف المسافة</span> <span className="choice-hint">نحددها من موقعك ونأكد القيمة معك</span>
                  </span>
                </label>
              </div>
            </fieldset>
            <p className="hint">القيمة للسطحة كاملة. {towPolicy}.</p>
          </div>
        ) : (
          <div className="form-block">
            <span className="label">قيمة السطحة</span>
            <p className="cell tow-price-line">{PRICE_PENDING_TEXT}</p>
          </div>
        )}

        <div className="form-block">
          <VehicleField catalog={catalog} choice={choice} notListedNote="اكتب سيارتك وحنا نرتب السطحة" />
          {tried && !chosen && (
            <p className="form-error" role="alert">
              اختر سيارتك أو اكتبها.
            </p>
          )}
        </div>

        <div className="form-block">
          <label className="label" htmlFor="tow-notes">
            تفاصيل <span style={{ fontWeight: 400, color: "var(--muted)" }}>(اختياري)</span>
          </label>
          <textarea
            id="tow-notes"
            name="notes"
            autoComplete="off"
            className="textarea"
            maxLength={NOTES_MAX}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثل: تطفي فجأة، أو ما تدق أبداً"
          />
        </div>

        <div className="memo">
          طلبك يوصلنا «تحت المراجعة»، ونتواصل معك على واتساب لترتيب السطحة. {replyRuleText(deadlines)}. وللمستعجل زر الاتصال تحت.
        </div>
        <ConsentNote />
      </form>

      <ActionBar>
        <SubmitMessage error={sendError} />
        <button type="submit" form="tow-form" className="btn btn-primary btn-lg" aria-disabled={!valid || sending} aria-busy={sending || undefined}>
          <Icon name="truck" size={20} />
          <SubmitLabel sending={sending}>أرسل طلب السطحة</SubmitLabel>
        </button>
        <a href={`tel:${CENTER.phoneTel}`} className="btn btn-secondary btn-icon" aria-label="اتصال مباشر">
          <Icon name="phone" size={20} />
        </a>
      </ActionBar>
      {dialog}
    </>
  );
}
