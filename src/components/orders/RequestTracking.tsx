"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ActionBar } from "@/components/shell/ActionBar";
import { AppBar } from "@/components/shell/AppBar";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { Corners } from "@/components/ui/Corners";
import { Icon } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";
import { CUSTOMER_STAGE_LABEL, KIND_LABEL, PAYMENT_TYPE_NAME, requestProgress } from "@/lib/demo/stages";
import type { RequestRow, RequestStage } from "@/lib/demo/types";
import { formatClock, formatShortDate } from "@/lib/format";
import { formatSar } from "@/lib/money";
import { slotLabel } from "@/lib/request-format";
import { buildWhatsAppLink } from "@/lib/whatsapp-requests";
import { RoadTrack } from "./RoadTrack";

const STAGE_NOTE: Partial<Record<RequestStage, string>> = {
  requested: "طلبك عندنا تحت المراجعة. خلال ١٢ ساعة كحد أقصى يوصلك على واتساب التأكيد والمبلغ، كامل أو عربون، ورابط الدفع.",
  confirmed: "اعتمدنا طلبك. رابط الدفع يوصلك على واتساب، أو تدفع كاش في المركز.",
  paid: "وصلنا الدفع، ونجهّز طلبك.",
  prep: "نجهّز القطع والموعد.",
  install: "سيارتك عند الفني الحين.",
  ready: "طلبك جاهز للاستلام من المركز.",
  delivered: "تم التسليم. الكشفية فيها القراءات قبل الشغل وبعده.",
};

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
      <AppBar title="تتبع الطلب" backHref="/orders" trailing={<span className="appbar-meta">{request.code}</span>} />
      <DemoBanner>الحالات يغيّرها المشرف من لوحة التحكم</DemoBanner>
      <main className="screen has-actionbar">
        <div className="page narrow">
          <div className="job-head">
            <span className="box-ic">
              <Icon name={request.kind === "keys" ? "key" : request.kind === "tow" ? "truck" : "car"} size={24} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h1 className="t-disp" style={{ fontSize: 18, lineHeight: 1.3 }}>
                {request.service_label}
              </h1>
              <div style={{ fontSize: 13, color: "var(--muted)" }}>
                {KIND_LABEL[request.kind]} لسيارة {request.vehicle_label}
              </div>
            </div>
            <span className={request.stage === "cancelled" ? "tag tag-dashed" : request.stage === "delivered" ? "tag tag-neutral" : "tag tag-accent"}>
              {CUSTOMER_STAGE_LABEL[request.stage]}
            </span>
          </div>

          <section className="steel blueprint track-road" aria-label="مرحلة الطلب">
            <Corners />
            <p className="track-now">{request.stage === "cancelled" ? (request.cancel_reason ?? "أُلغي الطلب") : STAGE_NOTE[request.stage]}</p>
            <RoadTrack stages={progress.stages} currentIndex={progress.currentIndex} delivered={progress.delivered} />
          </section>

          {approved && (
            <section className="blueprint approved" aria-labelledby="approved-title">
              <Corners />
              <h2 id="approved-title" className="approved-title">
                <Icon name="badgeCheck" size={20} />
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


          <h2 className="sec-title" style={{ marginTop: 26 }}>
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

          <section className="blueprint req-details" aria-labelledby="details-title">
            <Corners />
            <h2 id="details-title" className="t-disp" style={{ fontSize: 16 }}>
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

          {request.stage === "delivered" && (
            <Link href="/certificate/sample" className="btn btn-secondary btn-block" style={{ marginTop: 16 }}>
              <Icon name="scrollText" size={18} />
              افتح الكشفية
            </Link>
          )}
        </div>
      </main>

      <ActionBar>
        <a href={followUp} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-lg blueprint">
          <Corners />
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
