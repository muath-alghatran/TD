"use client";

import Link from "next/link";
import { useState } from "react";
import { returnDecideAction, returnProgressAction, returnRefundAction } from "@/lib/actions/admin/shipping";
import type { ReturnRowView } from "@/lib/db/admin/shipping";
import { parseHalalas } from "@/lib/validation/admin/shipping";
import { Chip } from "../kit/Chip";
import { useConfirm } from "../kit/ConfirmDialog";
import { EmptyState } from "../kit/EmptyState";
import { Field } from "../kit/Field";
import { formatDayTime } from "../kit/time";
import { useAdminHref } from "../shell/AdminHref";
import { INSPECTION_RESULTS, RETURN_BORNE_LABELS, RETURN_STATUS_LABELS, RETURN_TYPE_LABELS, sar } from "./labels";
import { ClaimBox } from "./ClaimBox";
import { useRun } from "./use-run";

/** ما يملكه الموظف في صفحة الإرجاع: القرار بالاعتماد، والاستلام والفحص بالشحن، والاسترداد بصلاحيته */
export interface ReturnCaps {
  decide: boolean;
  ship: boolean;
  refund: boolean;
  leader: boolean;
}

type Borne = "customer" | "centre";

/** من يتحمل الشحن افتراضياً في غير العدول: خطأ منا وتلف النقل والضمان على المركز */
function defaultBorne(type: ReturnRowView["type"]): Borne {
  return type === "withdrawal" ? "customer" : "centre";
}

/** لماذا لا يسجّل غير القائد استرداد هذا الإرجاع (نفس شروط return_refund في القاعدة)، أو null إن كان له */
function refundBlock(row: ReturnRowView, caps: ReturnCaps): string | null {
  if (caps.leader) return null;
  if (row.type === "withdrawal") return "استرداد العدول ومن يتحمل شحنه يقررهما القائد.";
  if (row.status !== "inspected") return "الاسترداد بعد تسجيل الفحص. التعويض بلا إرجاع للقائد.";
  if (row.inspection_result === "installed_reject") return "القطعة مرفوضة بالفحص (مركّبة أو مستعملة): استردادها للقائد.";
  return null;
}

function ReturnCard({ row, nowIso, caps, photoUrls }: { row: ReturnRowView; nowIso: string; caps: ReturnCaps; photoUrls: Record<string, string> }) {
  const href = useAdminHref();
  const { run, pending, error } = useRun();
  const { confirm, dialog } = useConfirm();
  const [borne, setBorne] = useState<Borne>(row.shipping_borne_by ?? defaultBorne(row.type));
  const [result, setResult] = useState<NonNullable<ReturnRowView["inspection_result"]>>(row.inspection_result ?? "restock");
  const [fate, setFate] = useState(row.part_fate ?? "");
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "manual_link">("cash");
  const [reference, setReference] = useState("");
  const [closeNote, setCloseNote] = useState("");

  const open = row.status === "approved" || row.status === "received" || row.status === "inspected";
  const canReceive = caps.ship && row.status === "approved";
  // بعد تسجيل الفحص لا يغيّر نتيجته ولا من يتحمل الشحن إلا القائد (return_progress في القاعدة): نموذج الفحص له وحده
  const canInspect = caps.ship && open && (row.status !== "inspected" || caps.leader);
  const resultLabel = INSPECTION_RESULTS.find((r) => r.key === row.inspection_result)?.label;
  const outcome = [
    resultLabel ? `النتيجة: ${resultLabel}` : null,
    row.shipping_borne_by ? `الشحن على ${RETURN_BORNE_LABELS[row.shipping_borne_by]}` : null,
    row.part_fate || null,
  ].filter((part): part is string => Boolean(part));
  // من يتحمل شحن العدول يكتبه القائد وحده (الملحق ب 6.2)
  const borneLocked = row.type === "withdrawal" && !caps.leader;
  const blocked = refundBlock(row, caps);
  const halalas = parseHalalas(amount);
  const amountOk = halalas !== null && Number.isFinite(halalas) && halalas > 0;
  const refundReady = amountOk && (method === "cash" || reference.trim() !== "");

  async function decide(decision: "approved" | "rejected") {
    const approve = decision === "approved";
    const ok = await confirm({
      title: approve ? `وافق على الإرجاع ${row.receipt_number}` : `ارفض الإرجاع ${row.receipt_number}`,
      details: approve
        ? [
            "تتغير حالة الإرجاع إلى «موافق عليه» ويراها العميل في «طلباتي».",
            note.trim() ? `ملاحظتك للعميل: ${note.trim()}` : "بدون ملاحظة للعميل.",
            "ما يتغير شيء في المبالغ: الاسترداد يُسجَّل هنا بعد الفحص.",
            "بعدها أرسل له قالب «قرار الإرجاع» من صفحة الطلب.",
          ]
        : [
            "تتغير حالة الإرجاع إلى «مرفوض» ويقرأ العميل السبب في «طلباتي».",
            `السبب: ${note.trim()}`,
            "الرفض نهائي لهذا الطلب، وما يتغير شيء في المبالغ.",
          ],
      confirmLabel: approve ? "وافق على الإرجاع" : "ارفض الإرجاع",
      tone: approve ? "default" : "danger",
    });
    if (!ok) return;
    run(
      () =>
        returnDecideAction({
          return_id: row.id,
          decision,
          note: note.trim() || null,
          // القائد يحدد من يتحمل شحن العدول عند الموافقة، وغيره لا يرسله
          shipping_borne_by: approve && row.type === "withdrawal" && caps.leader ? borne : null,
        }),
      approve ? "سجّلنا الموافقة على الإرجاع" : "سجّلنا رفض الإرجاع",
    );
  }

  async function received() {
    const ok = await confirm({
      title: `وصلت قطعة الإرجاع ${row.receipt_number}؟`,
      details: ["تتغير حالة الإرجاع إلى «وصلت القطعة».", "ما يتغير شيء في المبالغ: الاسترداد يُسجَّل هنا بعد الفحص."],
      confirmLabel: "وصلت، سجّل الاستلام",
    });
    if (ok) run(() => returnProgressAction({ return_id: row.id, status: "received" }), "سجّلنا استلام القطعة");
  }

  async function inspect() {
    const label = INSPECTION_RESULTS.find((r) => r.key === result)?.label ?? result;
    const ok = await confirm({
      title: `سجّل نتيجة الفحص: ${label}`,
      details: [
        borneLocked ? "من يتحمل شحن العدول يحدده القائد عند الاسترداد." : `الشحن على ${RETURN_BORNE_LABELS[borne]}.`,
        fate.trim() ? `مصير القطعة: ${fate.trim()}.` : "بدون مصير مكتوب للقطعة.",
        result === "transit_damaged" ? "بعدها افتح مطالبة الناقل بصور التلف." : "ما يتغير شيء في المبالغ هنا.",
      ],
      confirmLabel: "سجّل نتيجة الفحص",
    });
    if (ok)
      run(
        () =>
          returnProgressAction({
            return_id: row.id,
            status: "inspected",
            ...(borneLocked ? {} : { shipping_borne_by: borne }),
            inspection_result: result,
            part_fate: fate.trim() || null,
          }),
        "سجّلنا نتيجة الفحص",
      );
  }

  async function refund() {
    if (!amountOk || halalas === null) return;
    const early = row.status !== "inspected";
    const ok = await confirm({
      title: `سجّل استرداد ${sar(halalas)} للإرجاع ${row.receipt_number}`,
      details: [
        <>
          يُسجَّل استرداد <b>{sar(halalas)}</b> على الطلب <b className="num">{row.order_code}</b> (المدفوع بعد المسترد {sar(row.paid_net)}).
        </>,
        "تتغير حالة الإرجاع إلى «تم الاسترداد» ويراها العميل في «طلباتي».",
        ...(early ? ["تعويض بلا إرجاع: القطعة ما وصلت ولا فُحصت."] : []),
        ...(caps.leader ? [`شحن الإرجاع على ${RETURN_BORNE_LABELS[borne]}.`] : []),
        "المبلغ تسلّمه للعميل بنفس طريقة دفعه.",
      ],
      confirmLabel: "سجّل الاسترداد",
      tone: "danger",
      acknowledge: "فهمت أن الاسترداد يُسجَّل نهائياً ولا يُتراجع عنه",
    });
    if (!ok) return;
    run(
      () =>
        returnRefundAction({
          return_id: row.id,
          amount: halalas,
          method,
          reference: method === "manual_link" ? reference.trim() : null,
          shipping_borne_by: caps.leader ? borne : null,
        }),
      "سجّلنا الاسترداد",
    );
  }

  async function close() {
    const ok = await confirm({
      title: `أغلق الإرجاع ${row.receipt_number} بلا استرداد`,
      details: ["تتغير حالة الإرجاع إلى «مغلق» ويقرأ العميل السبب في «طلباتي».", `السبب: ${closeNote.trim()}`, "ما يُسجَّل أي استرداد، والإغلاق نهائي."],
      confirmLabel: "أغلق بلا استرداد",
      tone: "danger",
    });
    if (ok) run(() => returnDecideAction({ return_id: row.id, decision: "closed", note: closeNote.trim() }), "أغلقنا الإرجاع");
  }

  const photos = row.photos.filter((id) => photoUrls[id]);
  const borneField = (
    <Field label="من يتحمل شحن الإرجاع">
      {(p) => (
        <select {...p} className="input" value={borne} onChange={(e) => setBorne(e.target.value as Borne)}>
          <option value="customer">العميل</option>
          <option value="centre">المركز</option>
        </select>
      )}
    </Field>
  );

  return (
    <li className="card adm-sh-ret">
      <div className="adm-sh-attn-top">
        <Link className="adm-sh-queue-title num" href={href(`/orders/${row.order_code}`)}>
          {row.order_code}
        </Link>
        <Chip tone="neutral">{RETURN_TYPE_LABELS[row.type]}</Chip>
        <Chip tone={row.status === "inspected" || row.status === "closed" || row.status === "refunded" ? "ok" : "wait"}>{RETURN_STATUS_LABELS[row.status]}</Chip>
      </div>
      <p className="adm-cell-sub">
        {row.customer_name} · إيصال <span className="num">{row.receipt_number}</span> · {formatDayTime(row.created_at)}
      </p>
      {row.item_lines.length > 0 ? (
        <ul className="adm-sh-ret-items" aria-label="بنود الإرجاع">
          {row.item_lines.map((line, i) => (
            <li key={i}>
              {line.label} <span className="num">× {line.quantity}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {row.reason ? <p>سبب العميل: {row.reason}</p> : null}
      {photos.length > 0 ? (
        <div className="adm-sh-pkg-photos">
          {photos.map((id, i) => (
            // رابط مؤقت موقّع من الحاوية الخاصة، لا يمر بمحسّن الصور
            // eslint-disable-next-line @next/next/no-img-element
            <img key={id} src={photoUrls[id]} alt={`صورة ${i + 1} من العميل للإرجاع ${row.receipt_number}`} width={160} height={120} loading="lazy" />
          ))}
        </div>
      ) : null}
      {row.decision_note ? <p className="adm-sh-note">ملاحظة القرار للعميل: {row.decision_note}</p> : null}
      {row.refund_amount != null ? (
        <p>
          المسترد: <span className="num">{sar(row.refund_amount)}</span>
        </p>
      ) : null}

      {row.status === "submitted" ? (
        caps.decide ? (
          <fieldset className="adm-sh-fieldset" disabled={pending}>
            <legend>القرار</legend>
            <Field label="ملاحظة للعميل" hint="يقرؤها في «طلباتي». إلزامية عند الرفض (السبب)، واختيارية عند الموافقة (مثل طريقة إرسال القطعة)">
              {(p) => <textarea {...p} className="textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />}
            </Field>
            {row.type === "withdrawal" ? (
              caps.leader ? (
                borneField
              ) : (
                <p className="adm-cell-sub">من يتحمل شحن العدول يحدده القائد.</p>
              )
            ) : null}
            <div className="adm-sh-rowbtns">
              <button type="button" className="btn btn-primary" onClick={() => decide("approved")}>
                وافق على الإرجاع
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => decide("rejected")} disabled={note.trim().length < 3}>
                ارفض الإرجاع
              </button>
            </div>
          </fieldset>
        ) : (
          <p className="adm-cell-sub">القرار لمن يملك صلاحية الاعتماد.</p>
        )
      ) : null}

      {canReceive ? (
        <button type="button" className="btn btn-secondary" onClick={received} disabled={pending}>
          وصلت القطعة
        </button>
      ) : null}

      {canInspect ? (
        <fieldset className="adm-sh-fieldset" disabled={pending}>
          <legend>{row.status === "inspected" ? "تصحيح الفحص" : "الفحص عند الوصول"}</legend>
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
          {borneLocked ? <p className="adm-cell-sub">من يتحمل شحن العدول يحدده القائد عند الاسترداد.</p> : borneField}
          <Field label="مصير القطعة" optional hint="مثلاً: ترجع لحائل، أو للمورد، أو تُتلف">
            {(p) => <input {...p} className="input" value={fate} onChange={(e) => setFate(e.target.value)} maxLength={200} />}
          </Field>
          <button type="button" className="btn btn-primary" onClick={inspect}>
            سجّل نتيجة الفحص
          </button>
        </fieldset>
      ) : null}
      {(row.status === "inspected" || row.status === "refunded" || row.status === "closed") && outcome.length > 0 ? (
        <p className="adm-cell-sub">{outcome.join(" · ")}</p>
      ) : null}

      {open && caps.refund ? (
        blocked ? (
          <p className="adm-sh-note">{blocked}</p>
        ) : (
          <fieldset className="adm-sh-fieldset" disabled={pending}>
            <legend>{row.status === "inspected" ? "الاسترداد" : "تعويض بلا إرجاع"}</legend>
            <Field label="مبلغ الاسترداد (ر.س)" required hint={`الحد الأعلى ${sar(row.paid_net)}: المدفوع على الطلب بعد المسترد`}>
              {(p) => <input {...p} className="input num" dir="ltr" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}
            </Field>
            <Field label="طريقة الاسترداد">
              {(p) => (
                <select {...p} className="input" value={method} onChange={(e) => setMethod(e.target.value as "cash" | "manual_link")}>
                  <option value="cash">كاش في المركز</option>
                  <option value="manual_link">تحويل برقم عملية</option>
                </select>
              )}
            </Field>
            {method === "manual_link" ? (
              <Field label="رقم العملية" required hint="لا يتكرر في أي طلب">
                {(p) => <input {...p} className="input num" dir="ltr" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} />}
              </Field>
            ) : null}
            {caps.leader && !canInspect ? borneField : null}
            <button type="button" className="btn btn-primary" onClick={refund} disabled={!refundReady}>
              سجّل الاسترداد
            </button>
          </fieldset>
        )
      ) : null}

      {open && caps.decide ? (
        <fieldset className="adm-sh-fieldset" disabled={pending}>
          <legend>إغلاق بلا استرداد</legend>
          <Field label="سبب الإغلاق" required hint="يقرؤه العميل في «طلباتي»، مثل: أُعيد شحن القطعة الصحيحة">
            {(p) => <input {...p} className="input" value={closeNote} onChange={(e) => setCloseNote(e.target.value)} maxLength={500} />}
          </Field>
          <button type="button" className="btn btn-secondary" onClick={close} disabled={closeNote.trim().length < 3}>
            أغلق بلا استرداد
          </button>
        </fieldset>
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {row.inspection_result === "transit_damaged" || row.type === "transit_damage" ? (
        <ClaimBox shipmentId={row.shipment_id} returnId={row.id} claims={row.claim ? [row.claim] : []} defaultKind="damage" carrierCard={null} nowIso={nowIso} />
      ) : null}
      {dialog}
    </li>
  );
}

export function ReturnsPanel({ rows, nowIso, caps, photoUrls }: { rows: ReturnRowView[]; nowIso: string; caps: ReturnCaps; photoUrls: Record<string, string> }) {
  if (rows.length === 0) {
    return (
      <EmptyState icon="inbox" title="ما فيه طلبات إرجاع">
        طلب الإرجاع يوصل من العميل بصوره (عدول، أو خطأ منا، أو تلف نقل، أو ضمان). تقرر فيه هنا، ثم تسجّل استلام القطعة وفحصها واستردادها.
      </EmptyState>
    );
  }
  return (
    <ul className="adm-sh-attn" aria-label="طلبات الإرجاع">
      {rows.map((r) => (
        <ReturnCard key={r.id} row={r} nowIso={nowIso} caps={caps} photoUrls={photoUrls} />
      ))}
    </ul>
  );
}
