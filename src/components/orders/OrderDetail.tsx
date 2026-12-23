"use client";

import { useRouter } from "next/navigation";
import type { CSSProperties } from "react";
import { RequestServices } from "@/components/requests/RequestServices";
import { ActionBar } from "@/components/shell/ActionBar";
import { BackRow } from "@/components/shell/PageHead";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { Icon } from "@/components/ui/Icon";
import { ordersVersionAction } from "@/lib/actions/orders";
import { CENTER } from "@/lib/center-info";
import type { DbDriver } from "@/lib/db/exec/types";
import { formatClock, formatShortDate, monthsWord } from "@/lib/format";
import { useLiveChanges } from "@/lib/live/use-live";
import { formatSar } from "@/lib/money";
import { slotLabel } from "@/lib/request-format";
import { buildWhatsAppLink } from "@/lib/whatsapp-requests";
import { PRICE_AFTER_CONFIRM } from "@/data/services";
import {
  KIND_LABEL,
  PAYMENT_TEXT,
  PAYMENT_TYPE_NAME,
  RETURN_STATUS_LABEL,
  RETURN_TYPE_LABEL,
  isActiveStage,
  roadProgress,
  shipmentStatusText,
  stageNote,
  type OrderView,
} from "./model";
import { OrderActions } from "./OrderActions";
import { RoadTrack } from "./RoadTrack";
import { StatusBadge } from "./StatusBadge";

function eventTime(at: string): string {
  const d = new Date(at);
  const { time, period } = formatClock(d);
  return `${formatShortDate(d)}، ${time} ${period}`;
}

function Money({ value }: { value: number | null }) {
  return value === null ? <>{PRICE_AFTER_CONFIRM}</> : (
    <>
      <b className="t-data">{formatSar(value)}</b> ر.س
    </>
  );
}

/**
 * تتبع طلب من القاعدة بجلسة العميل (برومت v3.0 §4.1): المرحلة على الطريق، وموعد الرد أو مهلة الدفع بالدوام،
 * ومحطة «مع شركة الشحن» برقم التتبع ورابطه، والبنود بأسعارها وجودتها وضمانها، والرسوم والإجمالي وحالة
 * الدفع والمصدر، ومراحل الطلب بأوقاتها، والأزرار حسب المرحلة. يتحدث خلال ثوانٍ (Realtime أو استطلاع قصير).
 */
export function OrderDetail({ order, driver }: { order: OrderView; driver: DbDriver }) {
  const router = useRouter();
  useLiveChanges({ driver, table: "requests", filter: `id=eq.${order.id}`, poll: ordersVersionAction, onChange: () => router.refresh() });

  const progress = roadProgress(order, order.events);
  const approved = order.stage !== "requested" && order.stage !== "awaiting_data" && order.stage !== "cancelled" && order.total !== null;
  const when = slotLabel(order.approved_date, order.approved_time);
  const followUp = buildWhatsAppLink(`استفسار عن طلب ${order.code} — ${CENTER.nameAr}\nالطلب: ${order.service_label}`);
  const reached = new Map<string, string>();
  for (const e of order.events) if (e.type === "stage" && e.to_stage) reached.set(e.to_stage, e.at);
  const stageAt = (key: string) => reached.get(key) ?? (key === "delivered" ? reached.get("ready") : undefined);
  const delivery = order.fulfillment === "ship" || order.fulfillment === "local";
  const shipment = order.shipments[0] ?? null;
  const flagged = order.needs_attention && (order.needs_attention.startsWith("arrival") || order.needs_attention.startsWith("return") || order.needs_attention === "address_change");

  return (
    <>
      <BackRow label="تتبع الطلب" back="/orders" meta={order.code} />
      <DemoBanner>الحالات يغيّرها المشرف من لوحة التحكم</DemoBanner>
      <main id="main" className="screen has-actionbar">
        <div className="page narrow">
          <div className="job-head">
            <span className="tile-ic">
              <Icon name={order.kind === "keys" ? "key" : order.kind === "tow" ? "truck" : order.kind === "part" ? "package" : "car"} size={22} strokeWidth={1.75} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="job-title-row">
                <h1 className="job-title">{order.service_label}</h1>
                <span className="page-meta job-code">{order.code}</span>
              </div>
              <div className="job-sub">
                {KIND_LABEL[order.kind]} لسيارة {order.vehicle_label}
              </div>
            </div>{" "}
            <StatusBadge stage={order.stage} />
          </div>

          <section className="steel block track-road" aria-label="مرحلة الطلب">
            <p className="track-now">{stageNote(order, order.awaiting_fields)}</p>
            {order.deadline_text && (
              <p className="order-deadline in-block" data-testid="order-deadline">
                <Icon name="clock" size={16} />
                <span>{order.deadline_text}</span>
              </p>
            )}
            <RoadTrack stages={progress.stages} currentIndex={progress.currentIndex} delivered={progress.delivered} live={isActiveStage(order.stage)} />
          </section>

          {flagged && (
            <p className="card order-flag" role="status">
              <Icon name="info" size={18} />
              <span>وصلنا ملاحظتك ونراجعها معك. المشرف يتواصل معك على واتساب.</span>
            </p>
          )}

          <OrderActions order={order} />

          {shipment && (
            <section className="card order-ship" aria-labelledby="order-ship-title">
              <h2 id="order-ship-title" className="req-details-title">
                مع شركة الشحن
              </h2>
              <dl className="approved-grid">
                <div>
                  <dt>الشحنة</dt>
                  <dd>{shipmentStatusText(shipment.status)}</dd>
                </div>
                {shipment.carrier_name && (
                  <div>
                    <dt>الناقل</dt>
                    <dd>{shipment.carrier_name}</dd>
                  </div>
                )}
                {shipment.tracking_number && (
                  <div>
                    <dt>رقم التتبع</dt>
                    <dd className="t-data" translate="no">
                      {shipment.tracking_number}
                    </dd>
                  </div>
                )}
                {shipment.cartons > 0 && (
                  <div>
                    <dt>عدد الكراتين</dt>
                    <dd className="t-data">{shipment.cartons}</dd>
                  </div>
                )}
                {shipment.expected_at && (
                  <div>
                    <dt>الوصول المتوقع</dt>
                    {/* يوم بلا ساعة: المشرف يدخل تاريخاً فقط، وساعة الحفظ 12:00 ليست موعداً (القرار 384) */}
                    <dd>{formatShortDate(new Date(shipment.expected_at))}</dd>
                  </div>
                )}
              </dl>
              {shipment.tracking_url && (
                <a href={shipment.tracking_url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                  <Icon name="route" size={18} />
                  تتبّع الشحنة عند الناقل
                </a>
              )}
              {order.arrival && (
                <p className="order-done">
                  <Icon name="check" size={15} /> سجّلت وصول <span className="t-data">{order.arrival.cartons_received}</span> من <span className="t-data">{order.arrival.cartons_expected}</span> كراتين
                  {order.arrival.ok ? "، سليمة." : "، وفيها تلف."}
                </p>
              )}
            </section>
          )}

          {approved && (
            <section className="card approved" aria-labelledby="approved-title">
              <h2 id="approved-title" className="approved-title">
                <Icon name="circleCheck" size={20} strokeWidth={2} />
                معتمد
              </h2>
              <dl className="approved-grid">
                {when && (
                  <div>
                    <dt>الموعد</dt>
                    <dd>{when}</dd>
                  </div>
                )}
                <div>
                  <dt>الإجمالي</dt>
                  <dd>
                    <Money value={order.total} />
                  </dd>
                </div>
                {order.amount !== null && order.amount !== order.total && (
                  <div>
                    <dt>المطلوب الحين</dt>
                    <dd>
                      <Money value={order.amount} />
                    </dd>
                  </div>
                )}
                <div>
                  <dt>نوع الدفع</dt>
                  <dd>{order.payment_type ? PAYMENT_TYPE_NAME[order.payment_type] : "—"}</dd>
                </div>
                <div>
                  <dt>حالة الدفع</dt>
                  <dd data-testid="payment-status">{PAYMENT_TEXT[order.payment_status]}</dd>
                </div>
                {order.origin_name && (
                  <div>
                    <dt>مصدر القطعة</dt>
                    <dd>{order.origin_name}</dd>
                  </div>
                )}
              </dl>
              {order.stage === "confirmed" && order.payment_status !== "paid" && (
                <p className="approved-pay">
                  {delivery || order.payment_type !== "cash"
                    ? "رابط الدفع يوصلك على واتساب. الدفع الإلكتروني عبر ميسّر قريباً."
                    : "تدفع كاش في المركز، والمشرف يأكد استلام المبلغ."}
                </p>
              )}
              {order.paid_at && (
                <p className="approved-pay">
                  <Icon name="check" size={15} /> تأكد الدفع {order.payment_confirmation === "cash" ? "كاش في المركز" : "برابط الدفع"}.
                </p>
              )}
            </section>
          )}

          {order.lines.length > 0 && (
            <section className="card order-lines" aria-labelledby="order-lines-title">
              <h2 id="order-lines-title" className="req-details-title">
                بنود الطلب
              </h2>
              <ul className="order-lines-list">
                {order.lines.map((line) => (
                  <li key={line.id} className={line.status === "unavailable" ? "is-off" : undefined}>
                    <div className="order-line-main">
                      <b>{line.label}</b>
                      <span className="order-line-sub">
                        {line.grade_name ? `جودة ${line.grade_name}` : null}
                        {line.grade_name && line.quantity > 1 ? "، " : null}
                        {line.quantity > 1 ? (
                          <>
                            الكمية <span className="t-data">{line.quantity}</span>
                          </>
                        ) : null}
                      </span>
                      <span className="order-line-sub">
                        {line.status === "unavailable" ? "غير متوفرة" : line.warranty_months ? `ضمان ${monthsWord(line.warranty_months)}` : line.item_type === "part" ? "الضمان بعد التأكيد" : ""}
                      </span>
                    </div>
                    <span className="order-line-price">
                      <Money value={line.unit_price === null ? null : line.unit_price * line.quantity} />
                    </span>
                  </li>
                ))}
              </ul>
              {order.items_subtotal !== null && (
                <dl className="order-totals">
                  <div>
                    <dt>القطع والخدمات</dt>
                    <dd>
                      <Money value={order.items_subtotal} />
                    </dd>
                  </div>
                  {delivery && order.shipping_fee !== null && (
                    <div>
                      <dt>رسوم التوصيل</dt>
                      <dd>{order.shipping_fee === 0 ? "مجاني" : <Money value={order.shipping_fee} />}</dd>
                    </div>
                  )}
                  {order.discount_amount ? (
                    <div>
                      <dt>خصم</dt>
                      <dd>
                        <Money value={order.discount_amount} />
                      </dd>
                    </div>
                  ) : null}
                  {order.total !== null && (
                    <div className="order-total">
                      <dt>الإجمالي</dt>
                      <dd>
                        <Money value={order.total} />
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </section>
          )}

          <h2 className="sec-title" style={{ marginTop: 28 }}>
            مراحل الطلب
          </h2>
          <ol className="timeline">
            {progress.stages.map((stage, i) => {
              const next = progress.stages[i + 1];
              const at = stageAt(stage.key);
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
                      {stage.state === "current" ? <span className="tl-time now">الآن</span> : at && stage.state !== "next" ? <span className="tl-time">{eventTime(at)}</span> : null}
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
                <dd className="t-data">{order.code}</dd>
              </div>
              <div>
                <dt>أُرسل</dt>
                <dd>{eventTime(order.submitted_at)}</dd>
              </div>
              {order.slot_date && (
                <div>
                  <dt>الموعد المطلوب</dt>
                  <dd>{slotLabel(order.slot_date, order.slot_time)}</dd>
                </div>
              )}
              {order.fulfillment && (
                <div>
                  <dt>الاستلام</dt>
                  <dd>
                    {order.fulfillment === "fit" ? "تركيب في المركز" : order.fulfillment === "pickup" ? "استلام من المركز" : order.fulfillment === "local" ? "توصيل داخل حائل" : `توصيل إلى ${order.city_name ?? "مدينتك"}`}
                  </dd>
                </div>
              )}
              {order.address && (
                <div>
                  <dt>العنوان</dt>
                  <dd>{[order.address.recipient_name, order.address.district, order.address.short_address].filter(Boolean).join("، ")}</dd>
                </div>
              )}
              {order.promise_days_min !== null && order.promise_days_max !== null && order.stage !== "delivered" && order.stage !== "cancelled" && (
                <div>
                  <dt>مدة التوصيل المتوقعة</dt>
                  <dd>
                    <span className="t-data">{order.promise_days_min === order.promise_days_max ? order.promise_days_min : `${order.promise_days_min}-${order.promise_days_max}`}</span> أيام عمل
                  </dd>
                </div>
              )}
              <RequestServices request={{ service_key: order.id, service_label: order.service_label, services: order.services, problem_text: order.problem_text }} inList />
              {order.details.map((d) => (
                <div key={d.label}>
                  <dt>{d.label}</dt>
                  <dd>{d.value}</dd>
                </div>
              ))}
              {order.notes && (
                <div>
                  <dt>ملاحظاتك</dt>
                  <dd>{order.notes}</dd>
                </div>
              )}
              {order.returns.map((r) => (
                <div key={r.id}>
                  <dt>{RETURN_TYPE_LABEL[r.type]}</dt>
                  <dd>
                    إيصال <span className="t-data" translate="no">{r.receipt_number}</span>، {eventTime(r.created_at)}
                    <span className="req-return-status" data-status={r.status}>
                      {RETURN_STATUS_LABEL[r.status]}
                      {r.refund_amount != null ? (
                        <>
                          : <b className="t-data">{formatSar(r.refund_amount)}</b> ر.س
                        </>
                      ) : null}
                    </span>
                    {/* ملاحظة القرار تعليمات إرسال أو سبب رفض وإغلاق: بعد الاسترداد لا معنى لها بجانب المبلغ */}
                    {r.decision_note && r.status !== "refunded" ? <span className="req-return-note">{r.decision_note}</span> : null}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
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
