"use client";

import { useState } from "react";
import { Field, FormRow } from "@/components/admin/kit/Field";
import {
  cancelOrderAction,
  confirmPaymentAction,
  refundOrderAction,
} from "@/lib/actions/admin/orders";
import { formatSar } from "@/lib/money";
import { halalasToInput } from "@/lib/validation/admin/prices";
import { ActionDialog } from "./ActionDialog";
import type { OrderCore } from "./types";
import { useRun } from "./use-run";

type Method = "cash" | "manual_link";

function MethodFields({
  method,
  setMethod,
  reference,
  setReference,
  noCash,
}: {
  method: Method;
  setMethod: (m: Method) => void;
  reference: string;
  setReference: (v: string) => void;
  noCash: boolean;
}) {
  return (
    <>
      <fieldset className="adm-ord-fieldset">
        <legend className="label">طريقة الدفع</legend>
        <div className="adm-ord-radios">
          <label className="adm-check">
            <input
              type="radio"
              name="pay_method"
              checked={method === "cash"}
              disabled={noCash}
              onChange={() => setMethod("cash")}
            />
            <span>كاش في المركز</span>
          </label>
          <label className="adm-check">
            <input
              type="radio"
              name="pay_method"
              checked={method === "manual_link"}
              onChange={() => setMethod("manual_link")}
            />
            <span>رابط دفع يدوي</span>
          </label>
        </div>
        {noCash ? <p className="hint">طلب التوصيل ما يُدفع كاش.</p> : null}
      </fieldset>
      {method === "manual_link" ? (
        <Field
          label="رقم المرجع"
          hint="رقم العملية من الرابط، لا يتكرر في أي طلب"
          required
        >
          {(p) => (
            <input
              {...p}
              className="input t-data"
              dir="ltr"
              value={reference}
              maxLength={80}
              onChange={(e) => setReference(e.target.value)}
              autoComplete="off"
            />
          )}
        </Field>
      ) : null}
    </>
  );
}

/** «أكّد الدفع» كاشاً أو رابطاً يدوياً برقم مرجع فريد */
export function ConfirmPaymentDialog({
  open,
  onClose,
  order,
}: {
  open: boolean;
  onClose: () => void;
  order: OrderCore;
}) {
  const run = useRun();
  const noCash = order.fulfillment === "ship";
  const due = Math.max(0, (order.amount ?? 0) - order.paid_net);
  const [method, setMethod] = useState<Method>(
    noCash || order.payment_type === "full" ? "manual_link" : "cash",
  );
  const [amount, setAmount] = useState(halalasToInput(due));
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const ready =
    amount.trim() !== "" && (method === "cash" || reference.trim() !== "");
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`أكّد دفع الطلب ${order.code}`}
      confirmLabel="أكّد الدفع"
      disabled={!ready}
      details={[
        <>
          يُسجَّل دفع <b>{amount ? `${amount} ر.س` : "—"}</b>{" "}
          {method === "cash"
            ? "كاش في المركز"
            : `برابط يدوي${reference ? ` (المرجع ${reference})` : ""}`}
          .
        </>,
        "إذا اكتمل المطلوب صار الطلب «مدفوع» وثبتت حجوزات المخزون.",
        "رقم المرجع لا يتكرر: القائد يطابقه يومياً مع كشف الدفع.",
      ]}
      onConfirm={() =>
        run(
          () =>
            confirmPaymentAction({
              request_id: order.id,
              method,
              amount,
              reference: method === "manual_link" ? reference : null,
              note: note || null,
            }),
          "تم تأكيد الدفع",
        )
      }
    >
      <MethodFields
        method={method}
        setMethod={setMethod}
        reference={reference}
        setReference={setReference}
        noCash={noCash}
      />
      <FormRow cols={2}>
        <Field
          label="المبلغ المستلم (ر.س)"
          hint={
            order.amount != null
              ? `المطلوب ${formatSar(order.amount)} ر.س${order.paid_net > 0 ? `، والمدفوع ${formatSar(order.paid_net)}` : ""}`
              : undefined
          }
          required
        >
          {(p) => (
            <input
              {...p}
              className="input t-data"
              dir="ltr"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          )}
        </Field>
        <Field label="ملاحظة" optional>
          {(p) => (
            <input
              {...p}
              className="input"
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </Field>
      </FormRow>
    </ActionDialog>
  );
}

/** «استرد»: بصلاحية الاسترداد، ونهائي فبتأكيد صريح */
export function RefundDialog({
  open,
  onClose,
  order,
}: {
  open: boolean;
  onClose: () => void;
  order: OrderCore;
}) {
  const run = useRun();
  const [amount, setAmount] = useState(halalasToInput(order.paid_net));
  const [method, setMethod] = useState<Method>("cash");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const ready =
    amount.trim() !== "" &&
    reason.trim().length >= 3 &&
    (method === "cash" || reference.trim() !== "");
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      tone="danger"
      title={`استرد مبلغاً من الطلب ${order.code}`}
      confirmLabel="استرد المبلغ"
      disabled={!ready}
      acknowledge="فهمت أن الاسترداد يُسجَّل نهائياً ولا يُتراجع عنه"
      details={[
        <>
          يُسجَّل استرداد <b>{amount ? `${amount} ر.س` : "—"}</b> من المدفوع (
          <b>{formatSar(order.paid_net)} ر.س</b>).
        </>,
        "تتغير حالة الدفع إلى «مسترد» أو «مسترد جزئياً».",
        "الاسترداد الفعلي للعميل تسلّمه له بنفس طريقة الدفع.",
      ]}
      onConfirm={() =>
        run(
          () =>
            refundOrderAction({
              request_id: order.id,
              amount,
              reason,
              method,
              reference: method === "manual_link" ? reference : null,
            }),
          "تم تسجيل الاسترداد",
        )
      }
    >
      <MethodFields
        method={method}
        setMethod={setMethod}
        reference={reference}
        setReference={setReference}
        noCash={false}
      />
      <FormRow cols={2}>
        <Field
          label="مبلغ الاسترداد (ر.س)"
          hint={`الحد الأعلى ${formatSar(order.paid_net)} ر.س`}
          required
        >
          {(p) => (
            <input
              {...p}
              className="input t-data"
              dir="ltr"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          )}
        </Field>
        <Field label="سبب الاسترداد" required>
          {(p) => (
            <input
              {...p}
              className="input"
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
        </Field>
      </FormRow>
    </ActionDialog>
  );
}

/** «ألغِ» بسبب مكتوب */
export function CancelDialog({
  open,
  onClose,
  order,
}: {
  open: boolean;
  onClose: () => void;
  order: OrderCore;
}) {
  const run = useRun();
  const [reason, setReason] = useState("");
  const paid =
    order.payment_status === "paid" ||
    order.payment_status === "partially_refunded";
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      tone="danger"
      title={`ألغِ الطلب ${order.code}`}
      confirmLabel="ألغِ الطلب"
      disabled={reason.trim().length < 3}
      acknowledge={`فهمت أن إلغاء ${order.code} نهائي`}
      details={[
        "يصير الطلب «ملغي» ولا تتغير مرحلته بعدها إلا من القائد.",
        "ترجع حجوزات المخزون ويخرج الطلب من طوابير العمل.",
        paid
          ? "الطلب مدفوع: الإلغاء لا يردّ المبلغ، والاسترداد خطوة مستقلة بصلاحيته."
          : "ما فيه مبلغ مدفوع ليُسترد.",
      ]}
      onConfirm={() =>
        run(
          () =>
            cancelOrderAction({
              request_id: order.id,
              expected: order.stage,
              reason,
            }),
          `أُلغي الطلب ${order.code}`,
        )
      }
    >
      <Field label="سبب الإلغاء" hint="يُسجَّل في سجل الطلب" required>
        {(p) => (
          <textarea
            {...p}
            className="textarea"
            rows={2}
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
          />
        )}
      </Field>
    </ActionDialog>
  );
}
