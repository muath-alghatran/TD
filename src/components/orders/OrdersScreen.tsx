"use client";

import Link from "next/link";
import { RequestServices } from "@/components/requests/RequestServices";
import { loginHref } from "@/components/shell/UserMenu";
import { Icon } from "@/components/ui/Icon";
import { signOut } from "@/lib/demo/auth";
import { useDemoUser, useMyRequests } from "@/lib/demo/hooks";
import { KIND_LABEL, isActive, requestProgress } from "@/lib/demo/stages";
import type { RequestRow } from "@/lib/demo/types";
import { dayWord, formatDayDate, formatPrice } from "@/lib/format";
import { findOrderVehicle, vehicleLabel } from "@/lib/garage";
import { useGaragedVehicles, useHydrated, useLocalOrders } from "@/lib/local-store";
import { orderDaysLabel, orderProgress } from "@/lib/order-progress";
import { orderCode } from "@/lib/orders";
import { amountLabel, requestWhen, slotLabel } from "@/lib/request-format";
import { PromiseCountdown } from "./PromiseCountdown";
import { RoadTrack, StageBar } from "./RoadTrack";
import { StatusBadge } from "./StatusBadge";

function RequestRowLink({ request }: { request: RequestRow }) {
  const progress = requestProgress(request);
  const amount = amountLabel(request);
  const active = isActive(request);
  // «تحت المراجعة»: العدّاد يحمل وعد الرد، فيبقى من السطر الموعد المطلوب إن وُجد
  const requestedSlot = request.stage === "requested" ? slotLabel(request.slot_date, request.slot_time) : null;
  const note =
    request.stage === "cancelled"
      ? (request.cancel_reason ?? "أُلغي الطلب")
      : request.stage === "requested"
        ? requestedSlot
          ? `طلبت موعد ${requestedSlot}`
          : ""
        : requestWhen(request);
  return (
    <Link href={`/orders/${request.id}`} className="order-row">
      <div className="order-top">
        <div style={{ minWidth: 0 }}>
          <div className="order-name">{request.service_label}</div>
          <div className="order-sub">
            <span className="t-data" translate="no">
              {request.code}
            </span>
            {"، "}
            {KIND_LABEL[request.kind]} لسيارة {request.vehicle_label}
          </div>
          {/* الطلب بأكثر من خدمة أو بمشكلة مكتوبة: القائمة كاملة تحت العنوان المختصر */}
          <RequestServices request={request} variant="lines" />
        </div>{" "}
        <StatusBadge stage={request.stage} />
      </div>
      {/* العدّاد والطلب «تحت المراجعة» فقط؛ وباقي المراحل على سطر الموعد تحت المسار */}
      {request.stage === "requested" && <PromiseCountdown createdAt={request.created_at} />}
      <RoadTrack stages={progress.stages} currentIndex={progress.currentIndex} delivered={progress.delivered} live={active} />
      {(note || amount) && (
        <div className="order-foot">
          <span>{note}</span> {amount && <span className="order-amount">{amount}</span>}
        </div>
      )}
    </Link>
  );
}

/**
 * طلباتي — كل طلبات العميل من المخزن التجريبي بحالاتها ومسار المراحل، وتتحدث فوراً لما يغيّرها
 * المشرف من اللوحة (نافذة ثانية على نفس الجهاز). طلبات القطع المحفوظة قبل التحديث تبقى تحتها.
 */
export function OrdersScreen() {
  const hydrated = useHydrated();
  const user = useDemoUser();
  const requests = useMyRequests();
  const legacy = useLocalOrders();
  const vehicles = useGaragedVehicles();

  if (!hydrated) return null;

  return (
    <>
      {!user ? (
        <div className="card empty" style={{ marginTop: 20 }}>
          <span className="tile-ic">
            <Icon name="user" size={22} strokeWidth={1.75} />
          </span>
          <h2 className="empty-title">سجّل دخولك وتشوف طلباتك</h2>
          <p>طلباتك مربوطة برقم جوالك، وتتابع كل طلب هنا من «تحت المراجعة» لين التسليم.</p>
          <Link href={loginHref("/orders")} className="btn btn-primary btn-lg">
            دخول برقم الجوال
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </Link>
        </div>
      ) : requests.length === 0 ? (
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
          {requests.map((r) => (
            <RequestRowLink key={r.id} request={r} />
          ))}
        </div>
      )}

      {user && (
        <p className="orders-user">
          داخل باسم {user.name} برقم <span className="t-data">{user.phone}</span>{" "}
          <button type="button" className="sec-link" onClick={() => void signOut()}>
            خروج
          </button>
        </p>
      )}

      {legacy.length > 0 && (
        <section style={{ marginTop: 28 }} aria-labelledby="legacy-title">
          <h2 id="legacy-title" className="sec-title">
            طلبات قطع سابقة على هذا الجهاز
          </h2>
          <div className="orders-list" style={{ marginTop: 12 }}>
            {[...legacy]
              .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
              .map((order) => {
                const progress = orderProgress(order);
                const vehicle = findOrderVehicle(vehicles, order);
                return (
                  <Link key={order.id} href={`/orders/${order.id}`} className="order-row">
                    <div className="order-top">
                      <div style={{ minWidth: 0 }}>
                        <div className="order-name">{order.partName}</div>
                        <div className="order-sub">
                          <span className="t-data" translate="no">
                            {orderCode(order.id)}
                          </span>
                          {"، "}
                          {vehicle ? vehicleLabel(vehicle) : order.mode === "fit" ? "تركيب في المركز" : `توصيل إلى ${order.cityName}`}
                        </div>
                      </div>
                      <span className={progress.failed ? "tag tag-dashed" : progress.delivered ? "tag tag-neutral" : "tag tag-accent"}>
                        {progress.statusLabel}
                      </span>
                    </div>
                    <StageBar stages={progress.stages} />
                    <div className="order-foot">
                      <span>
                        {progress.failed
                          ? "سجّلناها ونبلغك فور توفرها"
                          : progress.delivered
                            ? `سُلّم في ${dayWord(order.actualDays ?? 0)}، والوعد ${orderDaysLabel(order)}`
                            : progress.dueAt
                              ? `الموعد المحسوب: ${formatDayDate(progress.dueAt)}`
                              : `خلال ${orderDaysLabel(order)} من الدفع`}
                      </span>
                      {!order.pricePending && (
                        <span className="order-amount">
                          <span className="t-data">{formatPrice(order.totalPrice)}</span> ر.س
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
          </div>
        </section>
      )}
    </>
  );
}
