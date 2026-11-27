"use client";

import Link from "next/link";
import { loginHref } from "@/components/shell/UserMenu";
import { Corners } from "@/components/ui/Corners";
import { Icon } from "@/components/ui/Icon";
import { signOut } from "@/lib/demo/auth";
import { useDemoUser, useMyRequests } from "@/lib/demo/hooks";
import { CUSTOMER_STAGE_LABEL, KIND_LABEL, requestProgress } from "@/lib/demo/stages";
import type { RequestRow } from "@/lib/demo/types";
import { dayWord, formatDayDate, formatPrice } from "@/lib/format";
import { findOrderVehicle, vehicleLabel } from "@/lib/garage";
import { useGaragedVehicles, useHydrated, useLocalOrders } from "@/lib/local-store";
import { orderDaysLabel, orderProgress } from "@/lib/order-progress";
import { orderCode } from "@/lib/orders";
import { amountLabel, requestWhen } from "@/lib/request-format";
import { StageBar } from "./RoadTrack";

function tagClass(r: RequestRow): string {
  if (r.stage === "cancelled") return "tag tag-dashed";
  if (r.stage === "delivered") return "tag tag-neutral";
  return "tag tag-accent";
}

function RequestRowLink({ request }: { request: RequestRow }) {
  const progress = requestProgress(request);
  const amount = amountLabel(request);
  return (
    <Link href={`/orders/${request.id}`} className="order-row">
      <div className="order-top">
        <div style={{ minWidth: 0 }}>
          <div className="order-name">{request.service_label}</div>
          <div className="order-sub">
            <span className="t-data" style={{ fontSize: 12 }}>
              {request.code}
            </span>
            {"، "}
            {KIND_LABEL[request.kind]} لسيارة {request.vehicle_label}
          </div>
        </div>
        <span className={tagClass(request)}>{CUSTOMER_STAGE_LABEL[request.stage]}</span>
      </div>
      <StageBar stages={progress.stages} />
      <div className="flex items-center justify-between gap-3" style={{ marginTop: 10, fontSize: 12.5 }}>
        <span style={{ color: "var(--muted)" }}>
          {request.stage === "cancelled" ? (request.cancel_reason ?? "أُلغي الطلب") : requestWhen(request)}
        </span>
        {amount && <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap" }}>{amount}</span>}
      </div>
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
        <div className="blueprint empty" style={{ marginTop: 20 }}>
          <Corners />
          <span className="box-ic">
            <Icon name="user" size={22} />
          </span>
          <div className="t-disp" style={{ fontSize: 19 }}>
            سجّل دخولك وتشوف طلباتك
          </div>
          <p>طلباتك مربوطة برقم جوالك، وتتابع كل طلب هنا من «تحت المراجعة» لين التسليم.</p>
          <Link href={loginHref("/orders")} className="btn btn-primary">
            <Icon name="user" size={18} />
            دخول برقم الجوال
          </Link>
        </div>
      ) : requests.length === 0 ? (
        <div className="blueprint empty" style={{ marginTop: 20 }}>
          <Corners />
          <span className="box-ic">
            <Icon name="package" size={22} />
          </span>
          <div className="t-disp" style={{ fontSize: 19 }}>
            ما عندك طلبات بعد
          </div>
          <p>احجز موعد، أو اطلب مفتاحك، وتابع طلبك هنا خطوة بخطوة.</p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <Link href="/booking" className="btn btn-primary">
              <Icon name="calendarCheck" size={18} />
              احجز موعد
            </Link>
            <Link href="/keys" className="btn btn-secondary">
              <Icon name="key" size={18} />
              اطلب مفتاحك
            </Link>
          </div>
        </div>
      ) : (
        <div className="blueprint orders-list" style={{ marginTop: 20 }}>
          <Corners />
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
          <div className="blueprint" style={{ marginTop: 12 }}>
            <Corners />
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
                          <span className="t-data" style={{ fontSize: 12 }}>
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
                    <div className="flex items-center justify-between gap-3" style={{ marginTop: 10, fontSize: 12.5 }}>
                      <span style={{ color: "var(--muted)" }}>
                        {progress.failed
                          ? "سجّلناها ونبلغك فور توفرها"
                          : progress.delivered
                            ? `سُلّم في ${dayWord(order.actualDays ?? 0)}، والوعد ${orderDaysLabel(order)}`
                            : progress.dueAt
                              ? `الموعد المحسوب: ${formatDayDate(progress.dueAt)}`
                              : `خلال ${orderDaysLabel(order)} من الدفع`}
                      </span>
                      {!order.pricePending && (
                        <span style={{ fontSize: 13, fontWeight: 600 }}>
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
