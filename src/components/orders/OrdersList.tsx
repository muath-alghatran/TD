"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { signOutCustomer } from "@/components/auth/session-client";
import { RequestServices } from "@/components/requests/RequestServices";
import { Icon } from "@/components/ui/Icon";
import { ordersVersionAction } from "@/lib/actions/orders";
import type { DbDriver } from "@/lib/db/exec/types";
import { formatSar } from "@/lib/money";
import { useLiveChanges } from "@/lib/live/use-live";
import { requestWhen, slotLabel } from "@/lib/request-format";
import { KIND_LABEL, PAYMENT_TEXT, isActiveStage, roadProgress, shipmentStatusText, type OrderSummary } from "./model";
import { RoadTrack } from "./RoadTrack";
import { StatusBadge } from "./StatusBadge";

/** سطر تحت المسار: الموعد أو سبب الإلغاء أو حالة الشحنة */
function noteOf(order: OrderSummary): string {
  if (order.stage === "cancelled") return order.cancel_reason && order.cancel_reason !== "customer" ? order.cancel_reason : "أُلغي الطلب";
  if (order.stage === "shipped" && order.shipment_status) return `الشحنة: ${shipmentStatusText(order.shipment_status)}`;
  if (order.stage === "requested" || order.stage === "awaiting_data") {
    const slot = slotLabel(order.slot_date, order.slot_time);
    return slot ? `طلبت موعد ${slot}` : "";
  }
  return requestWhen(order);
}

function OrderRow({ order }: { order: OrderSummary }) {
  const progress = roadProgress(order);
  const total = order.total ?? order.amount;
  const note = noteOf(order);
  return (
    <Link href={`/orders/${order.id}`} className="order-row">
      <div className="order-top">
        <div style={{ minWidth: 0 }}>
          <div className="order-name">{order.service_label}</div>
          <div className="order-sub">
            <span className="t-data" translate="no">
              {order.code}
            </span>
            {"، "}
            {KIND_LABEL[order.kind]} لسيارة {order.vehicle_label}
          </div>
          <RequestServices request={{ service_key: order.id, service_label: order.service_label, services: order.services, problem_text: order.problem_text }} variant="lines" />
        </div>{" "}
        <StatusBadge stage={order.stage} />
      </div>
      {order.deadline_text && (
        <p className={`order-deadline${order.needs_you ? " is-you" : ""}`}>
          <Icon name="clock" size={16} />
          <span>{order.deadline_text}</span>
        </p>
      )}
      <RoadTrack stages={progress.stages} currentIndex={progress.currentIndex} delivered={progress.delivered} live={isActiveStage(order.stage)} />
      {(note || total !== null) && (
        <div className="order-foot">
          <span>{note}</span>{" "}
          {total !== null && (
            <span className="order-amount">
              <span className="t-data">{formatSar(total)}</span> ر.س{order.payment_status !== "unpaid" ? `، ${PAYMENT_TEXT[order.payment_status]}` : ""}
            </span>
          )}
        </div>
      )}
    </Link>
  );
}

/**
 * قائمة «طلباتي» من القاعدة بجلسة العميل. تتحدث خلال ثوانٍ: Realtime في Supabase، واستطلاع قصير في المحلي
 * (useLiveChanges)، فتتغير الحالة هنا لما يعتمد المشرف أو ينقل الطلب.
 */
export function OrdersList({ orders, driver, customer }: { orders: OrderSummary[]; driver: DbDriver; customer: { name: string; phone: string } }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  useLiveChanges({ driver, table: "requests", poll: ordersVersionAction, onChange: () => router.refresh() });

  return (
    <>
      {orders.length === 0 ? (
        <div className="card empty" style={{ marginTop: 20 }}>
          <span className="tile-ic">
            <Icon name="package" size={22} strokeWidth={1.75} />
          </span>
          <h2 className="empty-title">ما عندك طلبات بعد</h2>
          <p>احجز موعد، أو اطلب مفتاحك، وتابع طلبك هنا خطوة بخطوة.</p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <Link href="/booking" className="btn btn-primary">
              احجز موعد
            </Link>
            <Link href="/keys" className="btn btn-secondary">
              اطلب مفتاحك
            </Link>
          </div>
        </div>
      ) : (
        <div className="orders-list" style={{ marginTop: 20 }}>
          {orders.map((o) => (
            <OrderRow key={o.id} order={o} />
          ))}
        </div>
      )}
      <p className="orders-user">
        داخل باسم {customer.name} برقم <span className="t-data">{customer.phone}</span>{" "}
        <button
          type="button"
          className="sec-link"
          disabled={leaving}
          onClick={async () => {
            setLeaving(true);
            await signOutCustomer();
            router.refresh();
          }}
        >
          خروج
        </button>
      </p>
    </>
  );
}
