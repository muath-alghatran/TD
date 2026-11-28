"use client";

import { useState, type FormEvent } from "react";
import { useLoginGate } from "@/components/auth/LoginDialog";
import { RequestSent } from "@/components/requests/RequestSent";
import { EMPTY_VEHICLE, VehicleField, initialVehicleDraft, rememberVehicle, resolveVehicle, type VehicleDraft } from "@/components/requests/VehicleField";
import { ActionBar } from "@/components/shell/ActionBar";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { LivePrice } from "@/components/ui/LivePrice";
import { keyPackagePriceKey, type KeyFulfillmentRow, type KeyPackageRow, type KeyTypeRow } from "@/lib/data/keys";
import type { VehicleRow } from "@/lib/data/vehicles";
import { createRequest } from "@/lib/demo/requests";
import type { RequestRow } from "@/lib/demo/types";
import { useGaragedVehicles, useHydrated } from "@/lib/local-store";

type KeyTypeChoice = KeyTypeRow["key"] | "unknown";

const SENT_SAY = "خلال ١٢ ساعة كحد أقصى يوصلك على واتساب التأكيد والمبلغ، كامل أو عربون، ورابط الدفع. وطلبك في «طلباتي» بحالة «تحت المراجعة».";

/**
 * طلب «مفتاحين مع البرمجة»: السيارة، ونوع المفتاح، وطريقة الاستلام، والملاحظات. «أرسل الطلب»
 * يطلب الدخول إذا العميل مو داخل ثم يكمل، والطلب يظهر في «طلباتي» بحالة «تحت المراجعة».
 */
export function KeysOrderForm({
  pkg,
  types,
  fulfillment,
  vehicles,
}: {
  pkg: KeyPackageRow;
  types: KeyTypeRow[];
  fulfillment: KeyFulfillmentRow[];
  vehicles: VehicleRow[];
}) {
  const hydrated = useHydrated();
  const garage = useGaragedVehicles();
  const { requireLogin, dialog } = useLoginGate();

  const [draft, setDraft] = useState<VehicleDraft | null>(null);
  const [keyType, setKeyType] = useState<KeyTypeChoice | null>(null);
  const [method, setMethod] = useState<KeyFulfillmentRow["key"]>("center");
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<RequestRow | null>(null);

  // أول اختيار للسيارة بعد معرفة كراجي على الجهاز
  const vehicleDraft = draft ?? (hydrated ? initialVehicleDraft(garage) : EMPTY_VEHICLE);
  const chosen = resolveVehicle(vehicleDraft, garage, vehicles);
  const valid = Boolean(chosen && keyType);
  const methodRow = fulfillment.find((f) => f.key === method);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!chosen || !keyType || !methodRow) return;
    requireLogin(async (user) => {
      const vehicle = rememberVehicle(vehicleDraft, chosen, vehicles, garage);
      const typeName = keyType === "unknown" ? "ما أعرف، حددوه لي" : (types.find((t) => t.key === keyType)?.name ?? "");
      const row = await createRequest({
        kind: "keys",
        customer_name: user.name,
        customer_phone: user.phone,
        ...vehicle,
        service_key: pkg.slug,
        service_label: pkg.name,
        slot_date: null,
        slot_time: null,
        notes: notes.trim(),
        details: [
          { label: "نوع المفتاح", value: typeName },
          { label: "طريقة الاستلام", value: methodRow.name },
        ],
      });
      setSent(row);
    });
  }

  if (sent) {
    return (
      <div className="page narrow" style={{ paddingTop: 20 }}>
        <RequestSent
          request={sent}
          say={SENT_SAY}
          anotherLabel="اطلب مفتاح لسيارة ثانية"
          onAnother={() => {
            setSent(null);
            setDraft(null);
            setKeyType(null);
            setNotes("");
            setTried(false);
          }}
        />
      </div>
    );
  }

  return (
    <>
      <form id="keys-form" className="page narrow" onSubmit={submit} noValidate>
        <div className="form-block">
          {hydrated && (
            <VehicleField
              vehicles={vehicles}
              garage={garage}
              draft={vehicleDraft}
              onChange={setDraft}
              notListedNote="اطلب ونأكد لك التوفر خلال ١٢ ساعة"
            />
          )}
          {tried && !chosen && (
            <p className="form-error" role="alert">
              اختر سيارتك أو اكتبها.
            </p>
          )}
        </div>

        <div className="form-block">
          <Choice<KeyTypeChoice>
            legend="نوع المفتاح"
            name="key_type"
            value={keyType}
            onChange={setKeyType}
            variant="cards"
            options={[
              ...types.map((t) => ({ value: t.key as KeyTypeChoice, label: t.name, hint: t.also })),
              { value: "unknown", label: "ما أعرف، حددوه لي", hint: "نحدده من سيارتك" },
            ]}
          />
          {tried && !keyType && (
            <p className="form-error" role="alert">
              اختر نوع المفتاح، أو «ما أعرف، حددوه لي».
            </p>
          )}
        </div>

        <div className="form-block">
          <Choice<KeyFulfillmentRow["key"]>
            legend="طريقة الاستلام"
            name="pickup"
            value={method}
            onChange={setMethod}
            variant="cards"
            options={fulfillment.map((f) => ({
              value: f.key,
              label: (
                <span className="choice-price-row">
                  <span>{f.name}</span>{" "}
                  {f.uses_package_price ? (
                    <LivePrice priceKey={keyPackagePriceKey(pkg.slug)} base={pkg.price} className="choice-price" />
                  ) : f.price !== null ? (
                    <LivePrice priceKey={`keys:${f.key}`} base={f.price} className="choice-price" />
                  ) : null}
                </span>
              ),
              hint:
                f.uses_package_price || (f.price !== null && f.duration_days !== null)
                  ? f.hint
                  : `${f.hint}. سعره ومدة توصيله يتأكدان في رسالة التأكيد`,
            }))}
          />
        </div>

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
            placeholder="مثل: ضاع المفتاح الوحيد، أو أبي مفتاح احتياط"
          />
        </div>

        <div className="memo">
          <b>ما تدفع شي الحين.</b> طلبك يوصلنا «تحت المراجعة»، وخلال ١٢ ساعة كحد أقصى يوصلك على واتساب التأكيد والمبلغ ورابط الدفع.
        </div>
      </form>

      <ActionBar>
        <button type="submit" form="keys-form" className="btn btn-primary btn-lg" aria-disabled={!valid}>
          <Icon name="send" size={20} />
          أرسل الطلب
        </button>
      </ActionBar>
      {dialog}
    </>
  );
}
