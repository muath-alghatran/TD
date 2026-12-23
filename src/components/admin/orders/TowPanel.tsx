"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DetailSection } from "@/components/admin/kit/DetailLayout";
import { Field, FormRow } from "@/components/admin/kit/Field";
import { useToast } from "@/components/admin/kit/Toast";
import {
  setTowBandAction,
  setTowDriverAction,
} from "@/lib/actions/admin/orders";

export interface TowBandOption {
  key: string;
  label: string;
}

export interface TowInfo {
  band: string | null;
  distance: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  plate: string | null;
}

/**
 * السطحة (برومت v3.0 §5.3): نطاق الخدمة (tow_scope وtow_excludes)، والسعر من شريحة جدول القائد،
 * وبيانات السائق يدوياً. الشرائح فارغة حتى يضعها القائد: بلا شرائح لا سعر ولا اختيار.
 */
export function TowPanel({
  requestId,
  bands,
  info,
  scope,
  editable,
}: {
  requestId: string;
  bands: TowBandOption[];
  info: TowInfo;
  scope: string;
  editable: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [band, setBand] = useState(info.band ?? "");
  const [name, setName] = useState(info.driver_name ?? "");
  const [phone, setPhone] = useState(info.driver_phone ?? "");
  const [plate, setPlate] = useState(info.plate ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function saveBand() {
    setBusy(true);
    setError(null);
    const r = await setTowBandAction({ request_id: requestId, band });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    toast.show({ message: "تم اختيار شريحة السطحة", tone: "success" });
    router.refresh();
  }
  async function saveDriver(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await setTowDriverAction({
      request_id: requestId,
      name,
      phone,
      plate: plate || null,
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    toast.show({ message: "حُفظت بيانات السائق", tone: "success" });
    router.refresh();
  }

  return (
    <DetailSection title="السطحة" id="tow">
      <p className="hint">الخدمة {scope}.</p>
      {bands.length === 0 ? (
        <p className="hint">
          ما فيه شرائح مسعّرة بعد: القائد يضعها من الأسعار ثم تختارها هنا.
        </p>
      ) : (
        <Field
          label="شريحة المسافة"
          hint={
            info.distance
              ? `المسافة المكتوبة: ${info.distance}`
              : "السعر من جدول القائد"
          }
        >
          {(p) => (
            <div className="adm-ord-inline">
              <select
                {...p}
                className="input"
                value={band}
                disabled={!editable}
                onChange={(e) => setBand(e.target.value)}
              >
                <option value="">اختر الشريحة</option>
                {bands.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.label}
                  </option>
                ))}
              </select>
              {editable ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={band === "" || busy}
                  onClick={() => void saveBand()}
                >
                  ثبّت الشريحة
                </button>
              ) : null}
            </div>
          )}
        </Field>
      )}
      <form className="adm-ord-driver" onSubmit={(e) => void saveDriver(e)}>
        <FormRow cols={3}>
          <Field label="اسم السائق" required>
            {(p) => (
              <input
                {...p}
                className="input"
                value={name}
                maxLength={80}
                disabled={!editable}
                onChange={(e) => setName(e.target.value)}
              />
            )}
          </Field>
          <Field label="جوال السائق" required>
            {(p) => (
              <input
                {...p}
                className="input t-data"
                dir="ltr"
                inputMode="tel"
                value={phone}
                disabled={!editable}
                onChange={(e) => setPhone(e.target.value)}
              />
            )}
          </Field>
          <Field label="لوحة السطحة" optional>
            {(p) => (
              <input
                {...p}
                className="input"
                value={plate}
                maxLength={20}
                disabled={!editable}
                onChange={(e) => setPlate(e.target.value)}
              />
            )}
          </Field>
        </FormRow>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        {editable ? (
          <button
            type="submit"
            className="btn btn-secondary"
            disabled={busy || name.trim() === "" || phone.trim() === ""}
          >
            احفظ بيانات السائق
          </button>
        ) : null}
      </form>
    </DetailSection>
  );
}
