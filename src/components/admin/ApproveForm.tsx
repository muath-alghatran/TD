"use client";

import { useState } from "react";
import { RequestServices } from "@/components/requests/RequestServices";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import type { BookingRulesRow } from "@/lib/data/booking";
import { PAYMENT_TYPE_LABELS, fillTemplate, findTemplate, type MessageTemplateRow } from "@/lib/data/messages";
import { phoneToWhatsApp } from "@/lib/demo/auth";
import { approveRequest } from "@/lib/demo/requests";
import type { DemoRole, PaymentType, RequestRow } from "@/lib/demo/types";
import { formatDayDate } from "@/lib/format";
import { clock12 } from "@/lib/hours";
import { formatSar, sarToHalalas } from "@/lib/money";
import { dayKey, parseDay } from "@/lib/request-format";

/** رابط wa.me لرقم العميل والرسالة جاهزة — إرسال حقيقي بضغطة من جوال المشرف، بلا ربط آلي */
export function waLink(phone: string, text: string): string {
  return `https://wa.me/${phoneToWhatsApp(phone)}?text=${encodeURIComponent(text)}`;
}

export function approvalMessage(
  templates: readonly MessageTemplateRow[],
  r: Pick<RequestRow, "customer_name" | "service_label">,
  a: { date: string; time: string; amount: number | null; payment_type: PaymentType },
): string {
  const tpl = findTemplate(templates, a.payment_type === "cash" ? "approved_cash" : "approved_online");
  return fillTemplate(tpl?.body ?? "", {
    name: r.customer_name,
    service: r.service_label,
    date: a.date ? formatDayDate(parseDay(a.date)) : undefined,
    time: a.time ? clock12(a.time) : undefined,
    amount: a.amount !== null ? formatSar(a.amount) : undefined,
    paymentType: PAYMENT_TYPE_LABELS[a.payment_type],
  });
}

/**
 * «اعتماد»: يثبّت الموعد، والمبلغ ونوعه (كامل، عربون، كاش في المركز)، ويعرض نص رسالة الواتساب
 * من src/data/messages قبل الإرسال. «إرسال على واتساب» يفتح wa.me وينقل الطلب لمرحلة التأكيد.
 */
export function ApproveForm({
  request,
  role,
  templates,
  rules,
  suggestedAmount,
}: {
  request: RequestRow;
  role: DemoRole;
  templates: MessageTemplateRow[];
  rules: BookingRulesRow;
  /** بالهللة — مبلغ مقترح يُعبَّأ في الحقل إن وُجد سعر محدد للطلب، وإلا null */
  suggestedAmount: number | null;
}) {
  const allSlots = rules.periods.flatMap((p) => p.slots);
  const [date, setDate] = useState(request.slot_date ?? dayKey(new Date()));
  const [time, setTime] = useState(request.slot_time ?? allSlots[0]);
  const [amountText, setAmountText] = useState(suggestedAmount !== null ? String(suggestedAmount / 100) : "");
  const [payment, setPayment] = useState<PaymentType>("full");

  const amountNumber = Number(amountText.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)));
  const amount = amountText.trim() && Number.isFinite(amountNumber) && amountNumber > 0 ? sarToHalalas(amountNumber) : null;
  const valid = Boolean(date && time && amount !== null);
  const message = approvalMessage(templates, request, { date, time, amount, payment_type: payment });

  return (
    <div className="adm-approve">
      <h3 className="adm-h">اعتماد الطلب</h3>
      {/* ما يُسعَّر: كل خدمات الطلب والمشكلة المكتوبة أمام المشرف وهو يكتب المبلغ */}
      <RequestServices request={request} className="adm-approve-svc" />
      <div className="adm-approve-grid">
        <div>
          <label className="label" htmlFor="ap-date">
            الموعد: اليوم
          </label>
          <input id="ap-date" className="input ltr-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="ap-time">
            الوقت
          </label>
          <select id="ap-time" value={time} onChange={(e) => setTime(e.target.value)}>
            {allSlots.map((s) => (
              <option key={s} value={s}>
                {clock12(s)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ap-amount">
            المبلغ (ر.س)
          </label>
          <input
            id="ap-amount"
            className="input ltr-input"
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            placeholder="مثل 450"
          />
        </div>
      </div>
      <div className="form-block" style={{ marginTop: 12 }}>
        <Choice<PaymentType>
          legend="نوع المبلغ"
            name="payment_type"
          variant="seg"
          value={payment}
          onChange={setPayment}
          options={[
            { value: "full", label: "كامل" },
            { value: "deposit", label: "عربون" },
            { value: "cash", label: "كاش في المركز" },
          ]}
        />
      </div>
      <div className="adm-msg">
        <div className="adm-msg-hd">
          <Icon name="messageCircle" size={16} />
          نص الرسالة قبل الإرسال
        </div>
        <pre className="adm-msg-body">{message}</pre>
      </div>
      {valid ? (
        <a
          href={waLink(request.customer_phone, message)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary btn-block"
          onClick={() => {
            if (amount === null) return;
            void approveRequest(request.id, { date, time, amount, payment_type: payment }, role);
          }}
        >
          <Icon name="send" size={18} />
          إرسال على واتساب
        </a>
      ) : (
        <button type="button" className="btn btn-primary btn-block" aria-disabled="true">
          <Icon name="send" size={18} />
          إرسال على واتساب
        </button>
      )}
      {!valid && <p className="hint">حدد الموعد والمبلغ عشان تكتمل الرسالة.</p>}
      <p className="hint">يفتح واتساب برقم العميل والرسالة جاهزة، وينقل الطلب إلى «معتمد».</p>
    </div>
  );
}
