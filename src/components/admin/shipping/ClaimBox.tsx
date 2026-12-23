"use client";

import { useState } from "react";
import { claimSaveAction } from "@/lib/actions/admin/shipping";
import type { CarrierCard } from "@/lib/db/admin/shipping";
import type { CarrierClaimsRow } from "@/lib/db/types";
import { halalasToInput, parseSarInput } from "@/lib/validation/admin/prices";
import { Chip } from "../kit/Chip";
import { CountdownBadge } from "../kit/CountdownBadge";
import { Field, FormRow } from "../kit/Field";
import { CLAIM_KIND_LABELS, CLAIM_STATUS_LABELS, sar } from "./labels";
import { useRun } from "./use-run";

/**
 * سجل مطالبة الناقل (الملحق ب 10.9): كل بلاغ تلف أو فقد يفتح سجلاً بعدّاد مهلة الناقل من بطاقته (فارغ إن لم
 * تُعبَّ البطاقة)، والمبلغ المطالَب والمسترد بالريال. الفتح والتعديل لمن عنده صلاحية الشحن.
 */
export function ClaimBox({
  shipmentId,
  returnId,
  claims,
  defaultKind,
  carrierCard,
}: {
  shipmentId: string | null;
  returnId?: string | null;
  claims: CarrierClaimsRow[];
  defaultKind: "damage" | "loss";
  carrierCard: CarrierCard | null;
  nowIso?: string;
}) {
  const { run, pending, error } = useRun();
  const [kind, setKind] = useState<"damage" | "loss">(defaultKind);
  const [claimed, setClaimed] = useState("");
  const [note, setNote] = useState("");
  const days = kind === "damage" ? carrierCard?.claim_days_damage : carrierCard?.claim_days_loss;

  function open() {
    const parsed = parseSarInput(claimed);
    if (!parsed.ok) return;
    run(
      () => claimSaveAction({ shipment_id: shipmentId, return_id: returnId ?? null, kind, claimed_amount: parsed.halalas, note: note.trim() || null }),
      "فتحنا سجل المطالبة",
      () => {
        setClaimed("");
        setNote("");
      },
    );
  }

  return (
    <section className="adm-sh-claims" aria-label="مطالبة الناقل">
      <h3 className="adm-sh-h3">مطالبة الناقل</h3>
      {claims.length === 0 ? <p className="adm-cell-sub">ما فتحت مطالبة بعد.</p> : null}
      <ul className="adm-sh-claim-list">
        {claims.map((c) => (
          <ClaimRow key={c.id} claim={c} />
        ))}
      </ul>
      {shipmentId ? (
        <fieldset className="adm-sh-fieldset" disabled={pending}>
          <legend>افتح مطالبة</legend>
          <FormRow cols={2}>
            <Field label="نوع البلاغ">
              {(p) => (
                <select {...p} className="input" value={kind} onChange={(e) => setKind(e.target.value as "damage" | "loss")}>
                  <option value="damage">تلف</option>
                  <option value="loss">فقد</option>
                </select>
              )}
            </Field>
            <Field label="المبلغ المطالَب (ريال)" optional>
              {(p) => <input {...p} className="input ltr-input" inputMode="decimal" value={claimed} onChange={(e) => setClaimed(e.target.value)} />}
            </Field>
          </FormRow>
          <Field label="ملاحظة" optional>
            {(p) => <input {...p} className="input" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          <p className="adm-cell-sub">
            {days != null
              ? `مهلة المطالبة من بطاقة الناقل: ${days} يوم من اليوم، والعدّاد يظهر بعد الفتح.`
              : "مهلة المطالبة غير معبّاة في بطاقة الناقل: تعبّيها من «المدن والناقلون» ليظهر العدّاد."}
          </p>
          <button type="button" className="btn btn-primary" onClick={open}>
            افتح مطالبة على الناقل
          </button>
        </fieldset>
      ) : (
        <p className="adm-cell-sub">أنشئ شحنة للطلب أولاً ليرتبط بها سجل المطالبة.</p>
      )}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </section>
  );
}

function ClaimRow({ claim }: { claim: CarrierClaimsRow }) {
  const { run, pending } = useRun();
  const [status, setStatus] = useState(claim.status);
  const [recovered, setRecovered] = useState(halalasToInput(claim.recovered_amount));
  function save() {
    const parsed = parseSarInput(recovered);
    if (!parsed.ok) return;
    run(() => claimSaveAction({ claim_id: claim.id, status, recovered_amount: parsed.halalas }), "حدّثنا المطالبة");
  }
  return (
    <li className="adm-sh-claim">
      <div className="adm-sh-attn-top">
        <Chip tone="neutral">{CLAIM_KIND_LABELS[claim.kind]}</Chip>
        <Chip tone={claim.status === "open" ? "wait" : "ok"}>{CLAIM_STATUS_LABELS[claim.status]}</Chip>
        {claim.deadline_at && claim.status === "open" ? <CountdownBadge due={claim.deadline_at} /> : null}
      </div>
      <p>
        المطالَب: <span className="num">{sar(claim.claimed_amount)}</span> · المسترد: <span className="num">{sar(claim.recovered_amount)}</span>
      </p>
      {claim.note ? <p className="adm-cell-sub">{claim.note}</p> : null}
      <FormRow cols={3}>
        <Field label="الحالة">
          {(p) => (
            <select {...p} className="input" value={status} onChange={(e) => setStatus(e.target.value as CarrierClaimsRow["status"])}>
              {Object.entries(CLAIM_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="المسترد (ريال)" optional>
          {(p) => <input {...p} className="input ltr-input" inputMode="decimal" value={recovered} onChange={(e) => setRecovered(e.target.value)} />}
        </Field>
        <div className="adm-sh-inline-btn">
          <button type="button" className="btn btn-secondary" onClick={save} disabled={pending}>
            احفظ المطالبة
          </button>
        </div>
      </FormRow>
    </li>
  );
}
