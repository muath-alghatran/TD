import Link from "next/link";
import { KIND_LABELS } from "@/lib/admin/orders/labels";
import { ordersViewPath, orderPath } from "@/lib/admin/orders/views";
import { AdminIcon, type AdminIconName } from "../kit/AdminIcon";
import { Chip } from "../kit/Chip";
import { CountdownBadge } from "../kit/CountdownBadge";
import { DetailSection } from "../kit/DetailLayout";
import { EmptyState } from "../kit/EmptyState";
import { StatCard, StatGrid } from "../kit/StatCard";
import { adminHref } from "../shell/surface";
import { SERVICE_GROUPS, SERVICE_GROUP_LABELS, type CounterKey, type TodayAlert, type TodayData, type TodayQueueItem, type TodaySlot } from "./types";

const COUNTERS: readonly { key: CounterKey; label: string; live: boolean; href: string }[] = [
  { key: "new", label: "جديد اليوم", live: true, href: ordersViewPath("new") },
  { key: "awaiting_approval", label: "بانتظار الاعتماد", live: true, href: ordersViewPath("awaiting_approval") },
  { key: "awaiting_pricing", label: "بانتظار تسعير القائد", live: false, href: ordersViewPath("awaiting_pricing") },
  { key: "awaiting_payment", label: "بانتظار الدفع", live: false, href: ordersViewPath("awaiting_payment") },
  { key: "to_prepare", label: "للتجهيز", live: false, href: ordersViewPath("to_prepare") },
  { key: "with_carrier", label: "مع شركة الشحن", live: false, href: ordersViewPath("with_carrier") },
  { key: "ready", label: "جاهز للاستلام", live: false, href: ordersViewPath("ready") },
  { key: "appointments_today", label: "مواعيد اليوم", live: false, href: "/appointments" },
];


const ALERT_ICON: Record<TodayAlert["kind"], AdminIconName> = {
  promise_risk: "clock",
  promise_broken: "clock",
  shipment_review: "truck",
  shipment_late: "truck",
  return_damage: "rotateCcw",
  needs_attention: "alertTriangle",
  price_request: "tag",
  discount_request: "banknote",
};

export function TodayCounters({ data }: { data: TodayData }) {
  return (
    <StatGrid label="عدادات اليوم">
      {COUNTERS.map((c) => (
        <StatCard key={c.key} label={c.label} value={data.counters[c.key]} tone={c.live && data.counters[c.key] > 0 ? "live" : "default"} href={adminHref(c.href)} />
      ))}
    </StatGrid>
  );
}

function QueueRow({ item }: { item: TodayQueueItem }) {
  return (
    <li className="adm-today-row">
      <Link href={adminHref(orderPath(item.code))} className="adm-today-link">
        <span className="adm-today-main">
          <span className="adm-today-code">{item.code}</span>
          <span className="adm-today-name">{item.customer_name}</span>
        </span>
        <span className="adm-today-sub">
          {KIND_LABELS[item.kind]}، {item.service_label}، {item.vehicle_label}
        </span>
      </Link>
      <span className="adm-today-side">
        {item.awaiting_pricing ? <Chip tone="outline" icon="tag">بانتظار التسعير</Chip> : null}
        {item.queue === "reply" && item.stage === "awaiting_data" ? <Chip tone="outline">بانتظار بيانات العميل</Chip> : null}
        <CountdownBadge due={item.clock.due} paused={item.clock.paused} frozenMs={item.clock.frozen_ms} />
      </span>
    </li>
  );
}

export function PromiseQueue({ data }: { data: TodayData }) {
  return (
    <DetailSection title="وعد الرد خلال 12 ساعة" id="today-queue">
      {data.queue.length === 0 ? (
        <EmptyState icon="circleCheck" title="ما فيه طلب ينتظر ردنا" heading={3} compact>
          الطلب الجديد يظهر هنا بوقته الباقي أول ما يوصل، والأقرب انتهاءً أولاً.
        </EmptyState>
      ) : (
        <ul className="adm-today-list" aria-label="طلبات بانتظار الرد، مرتبة بالوقت الباقي">
          {data.queue.map((item) => (
            <QueueRow key={item.id} item={item} />
          ))}
        </ul>
      )}
      {data.expired.length > 0 ? (
        <div className="adm-today-expired">
          <h3 className="adm-today-sub-title">انتهت مهلة الدفع ({data.expired.length.toLocaleString("en-US")})</h3>
          <p className="hint">رابط الدفع انتهت مهلته والطلب باقٍ «معتمد». أعد إرسال الرابط من الطلب، أو ألغِه بسببه.</p>
          <ul className="adm-today-list" aria-label="طلبات انتهت مهلة دفعها">
            {data.expired.map((item) => (
              <QueueRow key={item.id} item={item} />
            ))}
          </ul>
        </div>
      ) : null}
    </DetailSection>
  );
}

function SlotRow({ slot }: { slot: TodaySlot }) {
  return (
    <li className="adm-today-row">
      <Link href={adminHref(orderPath(slot.code))} className="adm-today-link">
        <span className="adm-today-main">
          <span className="adm-today-time">{slot.time}</span>
          <span className="adm-today-name">{slot.customer_name}</span>
        </span>
        <span className="adm-today-sub">
          {slot.code}، {slot.services.length > 0 ? slot.services.join(" + ") : slot.service_label}، {slot.vehicle_label}
        </span>
      </Link>
      <span className="adm-today-side">{slot.approved ? <Chip tone="outline" icon="calendarCheck">معتمد</Chip> : <Chip tone="dashed">موعد مقترح</Chip>}</span>
    </li>
  );
}

/** خط مواعيد اليوم: مجموعة خدمة في عمود، والطلب بخدمتين من مجموعتين يظهر في الاثنتين */
export function TodayTimeline({ data }: { data: TodayData }) {
  const groups = SERVICE_GROUPS.map((g) => ({ group: g, slots: data.slots.filter((s) => s.groups.includes(g)) })).filter((g) => g.slots.length > 0);
  return (
    <DetailSection
      title="مواعيد اليوم"
      id="today-slots"
      actions={
        <Link href={adminHref("/appointments")} className="btn btn-secondary">
          افتح المواعيد
        </Link>
      }
    >
      {groups.length === 0 ? (
        <EmptyState icon="calendar" title="ما فيه مواعيد اليوم" heading={3} compact>
          الموعد يظهر هنا لما يحجز عميل ليوم اليوم، أو تعتمد موعد طلب.
        </EmptyState>
      ) : (
        <div className="adm-today-groups">
          {groups.map(({ group, slots }) => (
            <section key={group} className="adm-today-group" aria-label={SERVICE_GROUP_LABELS[group]}>
              <h3 className="adm-today-sub-title">{SERVICE_GROUP_LABELS[group]}</h3>
              <ul className="adm-today-list">
                {slots.map((slot) => (
                  <SlotRow key={`${group}:${slot.id}`} slot={slot} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </DetailSection>
  );
}

export function TodayAlerts({ data }: { data: TodayData }) {
  return (
    <DetailSection title="تنبيهات" id="today-alerts">
      {data.alerts.length === 0 ? (
        <EmptyState icon="shield" title="ما فيه شي يحتاج تدخل" heading={3} compact>
          الوعد المهدد، والشحنات اللي تُراجع اليوم، والإرجاع والتلف تظهر هنا أول ما تصير.
        </EmptyState>
      ) : (
        <ul className="adm-today-list" aria-label="تنبيهات تحتاج متابعة">
          {data.alerts.map((alert) => (
            <li key={alert.id} className={`adm-today-row${alert.hot ? " is-hot" : ""}`}>
              <Link href={adminHref(alert.href)} className="adm-today-link">
                <span className="adm-today-main">
                  <AdminIcon name={ALERT_ICON[alert.kind]} size={18} strokeWidth={1.75} />
                  <span className="adm-today-name">{alert.title}</span>
                </span>
                <span className="adm-today-sub">{alert.detail}</span>
              </Link>
              {alert.hot ? <span className="adm-today-side"><Chip tone="live">يحتاج متابعة</Chip></span> : null}
            </li>
          ))}
        </ul>
      )}
    </DetailSection>
  );
}

