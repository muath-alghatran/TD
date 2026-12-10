"use client";

import Link from "next/link";
import { useState } from "react";
import { RequestServices } from "@/components/requests/RequestServices";
import { Icon } from "@/components/ui/Icon";
import type { BookingRulesRow } from "@/lib/data/booking";
import type { DocumentContext } from "@/lib/data/documents";
import { fillTemplate, findTemplate, type MessageTemplateRow } from "@/lib/data/messages";
import { logDemandGap } from "@/lib/demand-gap";
import { documentPath, ensureDocument, hasDocument } from "@/lib/demo/documents";
import { cancelRequest, confirmPayment, setStage } from "@/lib/demo/requests";
import { ADMIN_STAGE_LABEL, KIND_LABEL, PAYMENT_TYPE_NAME, WORK_STAGES, stageIndex } from "@/lib/demo/stages";
import type { DemoRole, RequestRow, RequestStage } from "@/lib/demo/types";
import { formatClock, formatShortDate } from "@/lib/format";
import { formatSar } from "@/lib/money";
import { slotLabel } from "@/lib/request-format";
import { ApproveForm, waLink } from "./ApproveForm";

const WORK_LABEL: Record<string, string> = {
  prep: "التجهيز",
  install: "التركيب",
  ready: "جاهز للاستلام",
  delivered: "تم التسليم",
};

function at(iso: string): string {
  const d = new Date(iso);
  const { time, period } = formatClock(d);
  return `${formatShortDate(d)}، ${time} ${period}`;
}

/**
 * تفاصيل الطلب المختار وإجراءاته حسب مرحلته: الاعتماد ورسالة واتساب، ثم تأكيد الدفع (محاكاة
 * ميسّر) أو تأكيد استلام الكاش (للمشرف فقط)، ثم أزرار المراحل بالترتيب. عند «تم التسليم» تتولد وثيقة صيانة الطلب ويظهر رابطها.
 */
export function RequestPanel({
  request,
  role,
  templates,
  rules,
  suggestedAmount,
  documentContext,
  onClose,
}: {
  request: RequestRow;
  role: DemoRole;
  templates: MessageTemplateRow[];
  rules: BookingRulesRow;
  suggestedAmount: number | null;
  /** ما يحتاجه توليد وثيقة الصيانة من الجداول — يقرؤه الخادم */
  documentContext: DocumentContext;
  onClose?: () => void;
}) {
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const current = stageIndex(request.stage);
  const paid = request.stage !== "requested" && request.stage !== "confirmed" && request.stage !== "cancelled";
  const readyTpl = findTemplate(templates, "ready_for_pickup");
  const readyMessage = readyTpl ? fillTemplate(readyTpl.body, { name: request.customer_name, service: request.service_label }) : "";

  return (
    <section className="card adm-panel" aria-labelledby="panel-title">
      <div className="adm-panel-hd">
        <div style={{ minWidth: 0 }}>
          <span className="tag tag-outline">{KIND_LABEL[request.kind]}</span>
          <h2 id="panel-title" className="adm-panel-title">
            {request.service_label}
          </h2>
          <p className="adm-panel-sub">
            <span className="t-data">{request.code}</span>، أُرسل {at(request.created_at)}
          </p>
        </div>
        {onClose && (
          <button type="button" className="icon-btn" aria-label="إغلاق التفاصيل" onClick={onClose}>
            <Icon name="x" size={18} />
          </button>
        )}
      </div>

      <dl className="adm-facts">
        <div>
          <dt>الحالة</dt>
          <dd>
            <span className={`tag ${request.stage === "cancelled" ? "tag-dashed" : "tag-accent"}`}>{ADMIN_STAGE_LABEL[request.stage]}</span>
          </dd>
        </div>
        <div>
          <dt>العميل</dt>
          <dd>
            {request.customer_name}، <span className="t-data">{request.customer_phone}</span>
          </dd>
        </div>
        <div>
          <dt>السيارة</dt>
          <dd>{request.vehicle_label}</dd>
        </div>
        <RequestServices request={request} inList />
        {request.slot_date && (
          <div>
            <dt>الموعد المطلوب</dt>
            <dd>{slotLabel(request.slot_date, request.slot_time)}</dd>
          </div>
        )}
        {request.approved_date && (
          <div>
            <dt>الموعد المعتمد</dt>
            <dd>{slotLabel(request.approved_date, request.approved_time)}</dd>
          </div>
        )}
        {request.amount !== null && (
          <div>
            <dt>المبلغ</dt>
            <dd>
              <b className="t-data">{formatSar(request.amount)}</b> ر.س، {request.payment_type ? PAYMENT_TYPE_NAME[request.payment_type] : ""}
            </dd>
          </div>
        )}
        {request.details.map((d) => (
          <div key={d.label}>
            <dt>{d.label}</dt>
            <dd>{d.value}</dd>
          </div>
        ))}
        {request.notes && (
          <div>
            <dt>ملاحظات العميل</dt>
            <dd>{request.notes}</dd>
          </div>
        )}
      </dl>

      {request.stage === "requested" && (
        <ApproveForm key={request.id} request={request} role={role} templates={templates} rules={rules} suggestedAmount={suggestedAmount} />
      )}

      {request.stage === "confirmed" && (
        <div className="adm-actions">
          <h3 className="adm-h">الدفع</h3>
          {request.payment_type !== "cash" && (
            <button type="button" className="btn btn-primary" onClick={() => void confirmPayment(request.id, "moyasar", role)}>
              <Icon name="creditCard" size={18} />
              تأكيد الدفع (محاكاة ميسّر)
            </button>
          )}
          {role === "supervisor" ? (
            <button type="button" className="btn btn-secondary" onClick={() => void confirmPayment(request.id, "cash", role)}>
              <Icon name="banknote" size={18} />
              تأكيد استلام الكاش
            </button>
          ) : (
            <p className="hint">تأكيد استلام الكاش للمشرف فقط — بدّل الدور من الأعلى.</p>
          )}
        </div>
      )}

      {(paid || request.stage === "confirmed") && (
        <div className="adm-actions">
          <h3 className="adm-h">المراحل</h3>
          <ol className="adm-stages">
            {WORK_STAGES.map((stage) => {
              const idx = stageIndex(stage);
              const done = current >= idx;
              const next = paid && idx === current + 1;
              return (
                <li key={stage}>
                  <button
                    type="button"
                    className={`btn ${next ? "btn-primary" : "btn-secondary"} adm-stage`}
                    aria-disabled={!next}
                    aria-pressed={done}
                    onClick={() => {
                      if (!next) return;
                      // الوثيقة تتولد لحظة التسليم (والسطحة بلا وثيقة)
                      void setStage(request.id, stage as RequestStage, role).then((row) => {
                        if (row) ensureDocument(row, documentContext);
                      });
                    }}
                  >
                    {done && <Icon name="check" size={16} />}
                    {WORK_LABEL[stage]}
                  </button>
                </li>
              );
            })}
          </ol>
          {!paid && <p className="hint">المراحل تبدأ بعد تأكيد الدفع.</p>}
          {request.stage === "ready" && readyMessage && (
            <a href={waLink(request.customer_phone, readyMessage)} target="_blank" rel="noopener noreferrer" className="sec-link">
              <Icon name="messageCircle" size={15} />
              بلّغ العميل إنه جاهز على واتساب
            </a>
          )}
          {hasDocument(request) && (
            <Link href={`${documentPath(request.id)}?from=admin`} className="sec-link" target="_blank">
              <Icon name="scrollText" size={15} />
              وثيقة الصيانة
            </Link>
          )}
        </div>
      )}

      {request.stage !== "delivered" && request.stage !== "cancelled" && (
        <div className="adm-cancel">
          {cancelling ? (
            <>
              <label className="label" htmlFor="cancel-reason">
                سبب الإلغاء
              </label>
              <input
                id="cancel-reason"
                className="input"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="مثل: القطعة غير متوفرة، أو العميل اعتذر"
              />
              <div className="flex gap-2.5" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    void cancelRequest(request.id, reason.trim(), role);
                    if (request.kind === "part") {
                      logDemandGap({
                        oemNumber: "",
                        partName: request.service_label,
                        make: "",
                        model: "",
                        year: 0,
                        cityName: "",
                        searchText: request.vehicle_label,
                        reason: reason.trim() || "أُلغي الطلب",
                      });
                    }
                    setCancelling(false);
                  }}
                >
                  تأكيد الإلغاء
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setCancelling(false)}>
                  تراجع
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="sec-link" onClick={() => setCancelling(true)}>
              إلغاء الطلب
            </button>
          )}
        </div>
      )}

      {request.cancel_reason && <p className="hint">سبب الإلغاء: {request.cancel_reason}</p>}

      <details className="adm-history">
        <summary>سجل الطلب</summary>
        <ol>
          {request.history.map((h, i) => (
            <li key={i}>
              {ADMIN_STAGE_LABEL[h.stage]} — {at(h.at)}، {h.by === "customer" ? "العميل" : h.by === "manager" ? "المدير" : "المشرف"}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
