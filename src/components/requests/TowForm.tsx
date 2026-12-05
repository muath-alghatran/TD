"use client";

import { useState, type FormEvent } from "react";
import { useLoginGate } from "@/components/auth/LoginDialog";
import { ActionBar } from "@/components/shell/ActionBar";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";
import type { VehicleRow } from "@/lib/data/vehicles";
import { createRequest } from "@/lib/demo/requests";
import type { RequestRow } from "@/lib/demo/types";
import { useGaragedVehicles, useHydrated } from "@/lib/local-store";
import { RequestSent } from "./RequestSent";
import { EMPTY_VEHICLE, VehicleField, initialVehicleDraft, rememberVehicle, resolveVehicle, type VehicleDraft } from "./VehicleField";

type GeoState = "idle" | "busy" | "ok" | "error";

/** الأزرار السريعة لسبب الطلب */
const REASONS = ["ما تشتغل", "بطارية", "كهرباء", "غيره"] as const;
type Reason = (typeof REASONS)[number];

const SENT_SAY = "نتواصل معك على واتساب لترتيب السطحة، والرد خلال 12 ساعة كحد أقصى. وتتابع طلبك من «طلباتي».";

/**
 * طلب سطحة — لتعطل التشغيل والأعطال الكهربائية، لا للحوادث. سياستها نص واحد من جدول site
 * (towPolicy): نصف قيمتها على المركز بعد قبول عرض السعر، والنصف الثاني في الفاتورة.
 * الموقع (حالي أو مكتوب) والسبب بضغطة والسيارة، والطلب ينحفظ في المخزن «تحت المراجعة».
 */
export function TowForm({ vehicles, towPolicy }: { vehicles: VehicleRow[]; towPolicy: string }) {
  const hydrated = useHydrated();
  const garage = useGaragedVehicles();
  const { requireLogin, dialog } = useLoginGate();

  const [draft, setDraft] = useState<VehicleDraft | null>(null);
  const [reason, setReason] = useState<Reason | null>(null);
  const [locationText, setLocationText] = useState("");
  const [mapLink, setMapLink] = useState<string | null>(null);
  const [geo, setGeo] = useState<GeoState>("idle");
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<RequestRow | null>(null);

  const vehicleDraft = draft ?? (hydrated ? initialVehicleDraft(garage) : EMPTY_VEHICLE);
  const chosen = resolveVehicle(vehicleDraft, garage, vehicles);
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
    requireLogin(async (user) => {
      const vehicle = rememberVehicle(vehicleDraft, chosen, vehicles, garage);
      const row = await createRequest({
        kind: "tow",
        customer_name: user.name,
        customer_phone: user.phone,
        ...vehicle,
        service_key: "tow",
        service_label: "طلب سطحة",
        slot_date: null,
        slot_time: null,
        notes: notes.trim(),
        details: [
          { label: "المشكلة", value: reason },
          ...(locationText.trim() ? [{ label: "الموقع", value: locationText.trim() }] : []),
          ...(mapLink ? [{ label: "الموقع على الخريطة", value: mapLink }] : []),
        ],
      });
      setSent(row);
    });
  }

  if (sent) {
    return (
      <div className="page narrow" style={{ paddingTop: 20 }}>
        <RequestSent request={sent} say={SENT_SAY} />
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
            <p className="tow-scope">لتعطل التشغيل والأعطال الكهربائية، لا للحوادث.</p>
          </div>
        </div>

        <ol className="steps" style={{ marginTop: 16 }}>
          <li>نرسل السطحة إلى موقعك وتنقل سيارتك إلى المركز.</li>
          <li>نفحص السيارة ونرسل لك عرض السعر مفصّلًا قبل أي عمل.</li>
          <li>{towPolicy}.</li>
        </ol>

        <div className="form-block">
          <Choice<Reason> legend="وش صار للسيارة؟" name="reason" variant="seg" value={reason} onChange={setReason} options={REASONS.map((r) => ({ value: r, label: r }))} />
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

        <div className="form-block">
          {hydrated && (
            <VehicleField vehicles={vehicles} garage={garage} draft={vehicleDraft} onChange={setDraft} notListedNote="اكتب سيارتك وحنا نرتب السطحة" />
          )}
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
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثل: تطفي فجأة، أو ما تدق أبداً"
          />
        </div>
      </form>

      <ActionBar>
        <button type="submit" form="tow-form" className="btn btn-primary btn-lg" aria-disabled={!valid}>
          <Icon name="truck" size={20} />
          أرسل طلب السطحة
        </button>
        <a href={`tel:${CENTER.phoneTel}`} className="btn btn-secondary btn-icon" aria-label="اتصال مباشر">
          <Icon name="phone" size={20} />
        </a>
      </ActionBar>
      {dialog}
    </>
  );
}
