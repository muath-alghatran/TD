"use client";

import { useState } from "react";
import { returnProgressAction } from "@/lib/actions/admin/shipping";
import type { ReturnRowView } from "@/lib/db/admin/shipping";
import { Chip } from "../kit/Chip";
import { useConfirm } from "../kit/ConfirmDialog";
import { EmptyState } from "../kit/EmptyState";
import { Field } from "../kit/Field";
import { formatDayTime } from "../kit/time";
import { INSPECTION_RESULTS, RETURN_BORNE_LABELS, RETURN_STATUS_LABELS, RETURN_TYPE_LABELS, sar } from "./labels";
import { ClaimBox } from "./ClaimBox";
import { useRun } from "./use-run";

/** من يتحمل الشحن افتراضياً: خطأ منا وتلف النقل على المركز، والعدول على العميل، والضمان على المركز */
function defaultBorne(type: ReturnRowView["type"]): "customer" | "centre" {
  return type === "withdrawal" ? "customer" : "centre";
}

function ReturnCard({ row, nowIso }: { row: ReturnRowView; nowIso: string }) {
  const { run, pending, error } = useRun();
  const { confirm, dialog } = useConfirm();
  const [borne, setBorne] = useState<"customer" | "centre">(row.shipping_borne_by ?? defaultBorne(row.type));
  const [result, setResult] = useState<NonNullable<ReturnRowView["inspection_result"]>>(row.inspection_result ?? "restock");
  const [fate, setFate] = useState(row.part_fate ?? "");
  const canReceive = row.status === "approved";
  const canInspect = row.status === "received" || row.status === "inspected" || row.status === "approved";

  async function received() {
    const ok = await confirm({
      title: `وصلت قطعة الإرجاع ${row.receipt_number}؟`,
      details: ["تتغير حالة الإرجاع إلى «وصلت القطعة».", "ما يتغير شيء في المبالغ: الاسترداد يتم من صفحة الطلب بعد الفحص."],
      confirmLabel: "وصلت، سجّل الاستلام",
    });
    if (ok) run(() => returnProgressAction({ return_id: row.id, status: "received" }), "سجّلنا استلام القطعة");
  }

  async function inspect() {
    const label = INSPECTION_RESULTS.find((r) => r.key === result)?.label ?? result;
    const ok = await confirm({
      title: `سجّل نتيجة الفحص: ${label}`,
      details: [
        `الشحن على ${RETURN_BORNE_LABELS[borne]}.`,
        fate.trim() ? `مصير القطعة: ${fate.trim()}.` : "بدون مصير مكتوب للقطعة.",
        result === "transit_damaged" ? "بعدها افتح مطالبة الناقل بصور التلف." : "ما يتغير شيء في المبالغ هنا.",
      ],
      confirmLabel: "سجّل نتيجة الفحص",
    });
    if (ok)
      run(
        () => returnProgressAction({ return_id: row.id, status: "inspected", shipping_borne_by: borne, inspection_result: result, part_fate: fate.trim() || null }),
        "سجّلنا نتيجة الفحص",
      );
  }

  return (
    <li className="card adm-sh-ret">
      <div className="adm-sh-attn-top">
        <span className="num">{row.order_code}</span>
        <Chip tone="neutral">{RETURN_TYPE_LABELS[row.type]}</Chip>
        <Chip tone={row.status === "inspected" || row.status === "closed" ? "ok" : "wait"}>{RETURN_STATUS_LABELS[row.status]}</Chip>
      </div>
      <p className="adm-cell-sub">
        {row.customer_name} · إيصال <span className="num">{row.receipt_number}</span> · {formatDayTime(row.created_at)}
      </p>
      {row.reason ? <p>{row.reason}</p> : null}
      {row.refund_amount != null ? <p>المسترد: <span className="num">{sar(row.refund_amount)}</span></p> : null}

      {canReceive ? (
        <button type="button" className="btn btn-secondary" onClick={received} disabled={pending}>
          وصلت القطعة
        </button>
      ) : null}

      {canInspect && row.status !== "closed" && row.status !== "refunded" ? (
        <fieldset className="adm-sh-fieldset" disabled={pending}>
          <legend>الفحص عند الوصول</legend>
          <div className="adm-sh-radios" role="radiogroup" aria-label="نتيجة الفحص">
            {INSPECTION_RESULTS.map((o) => (
              <label key={o.key} className="adm-sh-radio">
                <input type="radio" name={`res-${row.id}`} checked={result === o.key} onChange={() => setResult(o.key)} />
                <span>
                  {o.label}
                  <span className="adm-cell-sub">{o.hint}</span>
                </span>
              </label>
            ))}
          </div>
          <Field label="من يتحمل الشحن">
            {(p) => (
              <select {...p} className="input" value={borne} onChange={(e) => setBorne(e.target.value as "customer" | "centre")}>
                <option value="customer">العميل</option>
                <option value="centre">المركز</option>
              </select>
            )}
          </Field>
          <Field label="مصير القطعة" optional hint="مثلاً: ترجع لحائل، أو للمورد، أو تُتلف">
            {(p) => <input {...p} className="input" value={fate} onChange={(e) => setFate(e.target.value)} maxLength={200} />}
          </Field>
          <button type="button" className="btn btn-primary" onClick={inspect}>
            سجّل نتيجة الفحص
          </button>
        </fieldset>
      ) : null}
      {row.status === "inspected" || row.status === "refunded" || row.status === "closed" ? (
        <p className="adm-cell-sub">
          النتيجة: {INSPECTION_RESULTS.find((r) => r.key === row.inspection_result)?.label ?? "—"} · الشحن على{" "}
          {row.shipping_borne_by ? RETURN_BORNE_LABELS[row.shipping_borne_by] : "—"}
          {row.part_fate ? ` · ${row.part_fate}` : ""}
        </p>
      ) : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      {row.inspection_result === "transit_damaged" || row.type === "transit_damage" ? (
        <ClaimBox shipmentId={row.shipment_id} returnId={row.id} claims={row.claim ? [row.claim] : []} defaultKind="damage" carrierCard={null} nowIso={nowIso} />
      ) : null}
      {dialog}
    </li>
  );
}

export function ReturnsPanel({ rows, nowIso }: { rows: ReturnRowView[]; nowIso: string }) {
  if (rows.length === 0) {
    return (
      <EmptyState icon="inbox" title="ما فيه طلبات إرجاع">
        طلب الإرجاع يوصل من العميل بصوره (عدول، أو خطأ منا، أو تلف نقل، أو ضمان). تفتحه هنا وتسجّل استلام القطعة ثم الفحص.
      </EmptyState>
    );
  }
  return (
    <ul className="adm-sh-attn" aria-label="طلبات الإرجاع">
      {rows.map((r) => (
        <ReturnCard key={r.id} row={r} nowIso={nowIso} />
      ))}
    </ul>
  );
}

