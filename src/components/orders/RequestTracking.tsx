"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { RequestServices } from "@/components/requests/RequestServices";
import { ActionBar } from "@/components/shell/ActionBar";
import { BackRow } from "@/components/shell/PageHead";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { Icon } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";
import { documentPath, hasDocument } from "@/lib/demo/documents";
import { KIND_LABEL, PAYMENT_TYPE_NAME, isActive, requestProgress } from "@/lib/demo/stages";
import type { RequestRow, RequestStage } from "@/lib/demo/types";
import { formatClock, formatShortDate } from "@/lib/format";
import { formatSar } from "@/lib/money";
import { slotLabel } from "@/lib/request-format";
import { buildWhatsAppLink } from "@/lib/whatsapp-requests";
import { PromiseCountdown } from "./PromiseCountdown";
import { RoadTrack } from "./RoadTrack";
import { StatusBadge } from "./StatusBadge";

const STAGE_NOTE: Partial<Record<RequestStage, string>> = {
  requested: "طلبك عندنا تحت المراجعة. خلال 12 ساعة كحد أقصى يوصلك على واتساب التأكيد والمبلغ، كامل أو عربون، ورابط الدفع.",
  confirmed: "اعتمدنا طلبك. رابط الدفع يوصلك على واتساب، أو تدفع كاش في المركز.",
  paid: "وصلنا الدفع، ونجهّز طلبك.",
  prep: "نجهّز القطع والموعد.",
  install: "سيارتك عند الفني الحين.",
  ready: "طلبك جاهز للاستلام من المركز.",
  delivered: "تم التسليم. وثيقة الصيانة فيها الخدمات المنفذة والقطع المركبة والكشفية والضمان.",
};

/** السطحة نقل لا صيانة: تسليمها بلا وثيقة */
const TOW_DELIVERED_NOTE = "تم التسليم. وصلت سيارتك.";

function eventTime(at: string): string {
  const d = new Date(at);
  const { time, period } = formatClock(d);
  return `${formatShortDate(d)}، ${time} ${period}`;
}

/**
 * تتبع طلب من المخزن التجريبي: الحالة على الطريق، والموعد والمبلغ بعد الاعتماد، ومراحل الطلب
 * بأوقاتها، والتفاصيل. يتحدث فوراً لما يغيّره المشرف من اللوحة.
 */
export function RequestTracking({ request }: { request: RequestRow }) {
  const progress = requestProgress(request);
  const approved = request.stage !== "requested" && request.stage !== "cancelled" && request.amount !== null;
  const when = slotLabel(request.approved_date, request.approved_time);
  const followUp = buildWhatsAppLink(`استفسار عن طلب ${request.code} — ${CENTER.nameAr}\nالطلب: ${request.service_label}`);
  const reached = new Map(request.history.map((h) => [h.stage, h.at]));

  return (
    <>
      <BackRow label="تتبع الطلب" back="/orders" meta={request.code} />
      <DemoBanner>الحالات يغيّرها المشرف من لوحة التحكم</DemoBanner>
      <main id="main" className="screen has-actionbar">
        <div className="page narrow">
          <div className="job-head">
            <span className="tile-ic">
              <Icon name={request.kind === "keys" ? "key" : request.kind === "tow" ? "truck" : "car"} size={22} strokeWidth={1.75} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              {/* رقم الطلب بجانب العنوان تحت 1024، ومن 1024 في صف الرجوع */}
              <div className="job-title-row">
                <h1 className="job-title">{request.service_label}</h1>
                <span className="page-meta job-code">{request.code}</span>
              </div>
              <div className="job-sub">
                {KIND_LABEL[request.kind]} لسيارة {request.vehicle_label}
              </div>
            </div>{" "}
            <StatusBadge stage={request.stage} />
          </div>

          <section className="steel block track-road" aria-label="مرحلة الطلب">
            <p className="track-now">{request.stage === "cancelled" ? (request.cancel_reason ?? "أُلغي الطلب") : request.stage === "delivered" && request.kind === "tow" ? TOW_DELIVERED_NOTE : STAGE_NOTE[request.stage]}</p>
            {request.stage === "requested" && <PromiseCountdown createdAt={request.created_at} />}
            <RoadTrack stages={progress.stages} currentIndex={progress.currentIndex} delivered={progress.delivered} live={isActive(request)} />
          </section>

          {approved && (
            <section className="card approved" aria-labelledby="approved-title">
              <h2 id="approved-title" className="approved-title">
                <Icon name="circleCheck" size={20} strokeWidth={2} />
                معتمد
              </h2>
              <dl className="approved-grid">
                <div>
                  <dt>الموعد</dt>
                  <dd>{when ?? "يتحدد معك"}</dd>
                </div>
                <div>
                  <dt>المبلغ</dt>
                  <dd>
                    <b className="t-data">{formatSar(request.amount ?? 0)}</b> ر.س
                  </dd>
                </div>
                <div>
                  <dt>نوع الدفع</dt>
                  <dd>{request.payment_type ? PAYMENT_TYPE_NAME[request.payment_type] : "—"}</dd>
                </div>
              </dl>
              {request.stage === "confirmed" && (
                <p className="approved-pay">
                  {request.payment_type === "cash"
                    ? "تدفع كاش في المركز، والمشرف يأكد استلام المبلغ."
                    : "رابط الدفع يوصلك على واتساب. الدفع الإلكتروني عبر ميسّر قريباً."}
                </p>
              )}
              {request.paid_at && (
                <p className="approved-pay">
                  <Icon name="check" size={15} /> تأكد الدفع {request.payment_confirmation === "cash" ? "كاش في المركز" : "برابط الدفع"}.
                </p>
              )}
            </section>
          )}


          <h2 className="sec-title" style={{ marginTop: 28 }}>
            مراحل الطلب
          </h2>
          <ol className="timeline">
            {progress.stages.map((stage, i) => {
              const next = progress.stages[i + 1];
              const at = reached.get(stage.key as RequestStage) ?? (stage.key === "delivered" ? reached.get("ready") : undefined);
              return (
                <li key={stage.key} className={`tl-row ${stage.state === "next" ? "is-next" : ""}`} style={{ "--i": i } as CSSProperties}>
                  <div className="tl-rail">
                    <span className={`tl-node ${stage.state}`}>
                      {stage.state === "done" && <Icon name="check" size={13} strokeWidth={2.2} />}
                      {stage.state === "failed" && <Icon name="x" size={13} strokeWidth={2.2} />}
                    </span>
                    {next && <span className={`tl-line ${next.state !== "next" ? "" : "dashed"}`} />}
                  </div>
                  <div className="tl-body">
                    <div className="tl-head">
                      <span className="tl-title">{stage.label}</span>
                      {stage.state === "current" ? (
                        <span className="tl-time now">الآن</span>
                      ) : at && stage.state !== "next" ? (
                        <span className="tl-time">{eventTime(at)}</span>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          <section className="card req-details" aria-labelledby="details-title">
            <h2 id="details-title" className="req-details-title">
              تفاصيل الطلب
            </h2>
            <dl>
              <div>
                <dt>رقم الطلب</dt>
                <dd className="t-data">{request.code}</dd>
              </div>
              <div>
                <dt>أُرسل</dt>
                <dd>{eventTime(request.created_at)}</dd>
              </div>
              {request.slot_date && (
                <div>
                  <dt>الموعد المطلوب</dt>
                  <dd>{slotLabel(request.slot_date, request.slot_time)}</dd>
                </div>
              )}
              {/* خدمات الطلب كاملة والمشكلة المكتوبة — للطلب بأكثر من خدمة أو بـ«أخرى» */}
              <RequestServices request={request} inList />
              {request.details.map((d) => (
                <div key={d.label}>
                  <dt>{d.label}</dt>
                  <dd>{d.value}</dd>
                </div>
              ))}
              {request.notes && (
                <div>
                  <dt>ملاحظاتك</dt>
                  <dd>{request.notes}</dd>
                </div>
              )}
            </dl>
          </section>

          {hasDocument(request) && (
            <Link href={documentPath(request.id)} className="btn btn-secondary btn-block" style={{ marginTop: 16 }}>
              <Icon name="scrollText" size={18} />
              وثيقة الصيانة
            </Link>
          )}
        </div>
      </main>

      <ActionBar>
        <a href={followUp} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-lg">
          <Icon name="messageCircle" size={20} />
          اسأل عن طلبك على واتساب
        </a>
        <a href={`tel:${CENTER.phoneTel}`} className="btn btn-secondary btn-icon" aria-label="اتصال مباشر">
          <Icon name="phone" size={20} />
        </a>
      </ActionBar>
    </>
  );
}
