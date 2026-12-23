import { attentionText } from "@/components/admin/shipping/labels";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Chip } from "@/components/admin/kit/Chip";
import { CountdownBadge } from "@/components/admin/kit/CountdownBadge";
import {
  DetailLayout,
  DetailSection,
  Facts,
} from "@/components/admin/kit/DetailLayout";
import { LockedValue } from "@/components/admin/kit/LockedValue";
import { Timeline } from "@/components/admin/kit/Timeline";
import { formatDay, formatDayTime } from "@/components/admin/kit/time";
import { DiscountList } from "@/components/admin/orders/DiscountList";
import {
  MessagePanel,
  type MessageChoice,
} from "@/components/admin/orders/MessagePanel";
import { NotesPanel } from "@/components/admin/orders/NotesPanel";
import { OrderActions } from "@/components/admin/orders/OrderActions";
import { OrderItems } from "@/components/admin/orders/OrderItems";
import { OrderLive } from "@/components/admin/orders/OrderLive";
import {
  TowPanel,
  type TowBandOption,
} from "@/components/admin/orders/TowPanel";
import type {
  ApproveContext,
  OrderCore,
} from "@/components/admin/orders/types";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { RequestServices } from "@/components/requests/RequestServices";
import { availableActions, documentApplies } from "@/lib/admin/orders/actions";
import {
  awaitingFieldsText,
  FULFILLMENT_LABELS,
  KIND_TITLES,
  STAGE_TONES,
} from "@/lib/admin/orders/labels";
import { daysRangeText } from "@/lib/admin/orders/promise";
import { toTimeline } from "@/lib/admin/orders/timeline";
import { vinMakeConflict } from "@/lib/admin/orders/vin-make";
import { loadOrderDetail, loadOrderSettings } from "@/lib/db/admin/orders";
import { dbDriver } from "@/lib/db/driver";
import { can } from "@/lib/db/session";
import { getBookingRules } from "@/lib/data/booking";
import { getDocumentContext } from "@/lib/data/documents";
import { getSite, towScopeLine } from "@/lib/data/site";
import { kashfiyaParts } from "@/lib/kashfiya-parts";
import { formatRequestCodeInput } from "@/lib/admin/orders/code";
import {
  PAYMENT_STATUS_LABELS,
  STAFF_STAGE_LABELS,
} from "@/lib/domain/transitions";
import { formatSar } from "@/lib/money";

export const metadata: Metadata = { title: "الطلب" };

const PAYMENT_METHOD_NAMES = {
  cash: "كاش",
  manual_link: "رابط يدوي",
  moyasar: "ميسّر",
} as const;

function Money({ value, leader }: { value: number | null; leader: boolean }) {
  if (value == null) return <span className="muted">بانتظار التسعير</span>;
  const text = <span className="t-data">{formatSar(value)} ر.س</span>;
  return leader ? text : <LockedValue>{text}</LockedValue>;
}

/** صفحة الطلب (برومت v3.0 §5.3): الحقائق والبنود الثابتة والإجراءات حسب المرحلة والرسالة والسجل */
export default async function OrderPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { session, db } = await requireSection("orders");
  const { code: raw } = await params;
  const code = formatRequestCodeInput(decodeURIComponent(raw));
  if (!code) notFound();

  const settings = await loadOrderSettings(db);
  const isLeader = session.staff.role === "leader";
  const perms = isLeader ? ("all" as const) : session.staff.permissions;
  const detail = await loadOrderDetail(db, code, {
    canSeeFullPhone: can(session, "view_full_phone"),
    canMessage: can(session, "approve") || isLeader,
    settings,
  });
  if (!detail) notFound();

  const [bookingRules, docContext, site] = await Promise.all([
    getBookingRules(),
    getDocumentContext(),
    getSite(),
  ]);
  const kParts = kashfiyaParts(
    {
      kind: detail.kind,
      service_key: detail.service_key,
      services: detail.services,
    },
    docContext,
  );

  const hasUnpriced =
    detail.items.some((i) => i.unit_price == null) ||
    detail.price_requests.length > 0;
  const actions = availableActions(
    {
      kind: detail.kind,
      stage: detail.stage,
      payment_status: detail.payment_status,
      payment_type: detail.payment_type,
      fulfillment: detail.fulfillment,
      has_unpriced: hasUnpriced,
      items: detail.items.map((i) => ({
        item_type: i.item_type,
        status: i.status,
        unit_price: i.unit_price,
        matched_at: i.matched ? "matched" : null,
      })),
      has_customer_shipment: detail.has_customer_shipment,
      has_invoice: detail.invoice !== null,
      has_paid_amount: detail.paid_net > 0,
    },
    perms,
  );

  const order: OrderCore = {
    id: detail.id,
    code: detail.code,
    kind: detail.kind,
    stage: detail.stage,
    payment_status: detail.payment_status,
    payment_type: detail.payment_type,
    fulfillment: detail.fulfillment,
    total: detail.total,
    amount: detail.amount,
    paid_net: detail.paid_net,
    slot_date: detail.slot_date,
    slot_time: detail.slot_time,
    approved_date: detail.approved_date,
    approved_time: detail.approved_time,
    items: detail.items,
  };

  const needsSlot =
    detail.kind === "booking" ||
    detail.kind === "keys" ||
    detail.kind === "tasfiya" ||
    (detail.kind === "part" && detail.fulfillment === "fit");
  const approve: ApproveContext = {
    deposit_percent: settings.deposit_percent ?? null,
    origins: detail.origins,
    suppliers: detail.suppliers,
    needs_slot: needsSlot,
    service_groups: [
      ...(kParts.alignment ? (["alignment"] as const) : []),
      ...(kParts.electrical ? (["electrical"] as const) : []),
    ],
    slot_rules: {
      closed_weekdays: bookingRules.closed_weekdays,
      periods: bookingRules.periods.map((p) => ({
        name: p.name,
        slots: p.slots,
      })),
      capacity: settings.slot_capacity ?? {},
      min_lead_days: bookingRules.min_lead_days,
    },
  };

  const choices: MessageChoice[] = [];
  const beforeApproval =
    detail.stage === "requested" || detail.stage === "awaiting_data";
  if (detail.stage === "confirmed")
    choices.push({ key: "approval", label: "رسالة الاعتماد" });
  if (detail.stage === "awaiting_data")
    choices.push({ key: "awaiting_data", label: "بانتظار بيانات منك" });
  if (
    detail.removed_items.length > 0 &&
    (beforeApproval || detail.stage === "confirmed")
  )
    choices.push({ key: "item_unavailable", label: "لم تتوفر" });
  if (detail.payment_status === "expired")
    choices.push({ key: "payment_expired", label: "انتهت مهلة الدفع" });
  if (detail.stage === "ready")
    choices.push({ key: "ready_for_pickup", label: "جاهز للاستلام" });

  const vinIssue =
    detail.vin && detail.vehicle_make
      ? vinMakeConflict(detail.vin, detail.vehicle_make)
      : null;
  const originName = detail.origin_id
    ? (detail.origins.find((o) => o.id === detail.origin_id)?.name ??
      detail.origin_id)
    : null;
  const promise = daysRangeText(
    detail.promise.days_min,
    detail.promise.days_max,
  );
  const timeline = toTimeline(
    detail.events,
    new Map(Object.entries(detail.staff_names)),
  ).map((e) => ({
    id: e.id,
    at: e.at,
    title: e.title,
    actor: e.actor,
    detail: e.detail,
    tone: e.tone,
  }));
  const slot = detail.approved_date ?? detail.slot_date;
  const slotTime = detail.approved_time ?? detail.slot_time;
  const disabledNote =
    actions.find((a) => !a.enabled && a.reason)?.reason ?? null;

  const towBands: TowBandOption[] = (settings.tow_bands ?? []).map((b) => ({
    key: b.key,
    label: b.label,
  }));
  const towDetail = (label: string) =>
    detail.details.find((d) => d.label === label)?.value ?? null;
  const towBandLabel = towDetail("المسافة");

  return (
    <>
      <OrderLive driver={dbDriver()} />
      <DetailLayout
        title={
          <span className="t-data" dir="ltr">
            {detail.code}
          </span>
        }
        kind={KIND_TITLES[detail.kind]}
        back={{ href: adminHref("/orders"), label: "الطلبات" }}
        status={
          <>
            <Chip
              tone={
                hasUnpriced && detail.stage === "requested"
                  ? "wait"
                  : STAGE_TONES[detail.stage]
              }
            >
              {hasUnpriced && detail.stage === "requested"
                ? "بانتظار تسعير القائد"
                : STAFF_STAGE_LABELS[detail.stage]}
            </Chip>
            <Chip
              tone={detail.payment_status === "paid" ? "accent" : "outline"}
            >
              {PAYMENT_STATUS_LABELS[detail.payment_status]}
            </Chip>
          </>
        }
        countdown={
          detail.clock ? (
            <CountdownBadge
              due={detail.clock.due}
              paused={detail.clock.paused}
              frozenMs={detail.clock.frozen_ms}
            />
          ) : null
        }
        meta={
          detail.clock ? (
            <span className="muted">
              {detail.clock.kind === "reply"
                ? "وعد الرد على العميل"
                : "مهلة رابط الدفع"}
            </span>
          ) : (
            <span className="muted">
              وصل {formatDayTime(detail.submitted_at)}
            </span>
          )
        }
        timeline={<Timeline events={timeline} />}
        actions={
          <OrderActions
            order={order}
            actions={actions}
            approve={approve}
            kashfiya={kParts}
            savedKashfiya={detail.kashfiya}
            isLeader={isLeader}
            shipHref={adminHref(
              `/shipping/new?order=${encodeURIComponent(detail.code)}`,
            )}
          />
        }
        actionsNote={
          disabledNote ??
          (actions.length === 0
            ? "ما فيه إجراء متاح لك على هذا الطلب الآن."
            : undefined)
        }
      >
        {detail.margin_low && !isLeader ? (
          <p className="adm-ord-alert" role="status">
            هامش هذا الطلب أقل من الحد الذي وضعه القائد. راجعه معه قبل أي خصم.
          </p>
        ) : null}
        {detail.needs_attention ? (
          <p className="adm-ord-alert" role="status">
            {attentionText(detail.needs_attention)}
          </p>
        ) : null}
        {detail.stage === "awaiting_data" ? (
          <p className="adm-ord-alert" role="status">
            بانتظار بيانات من العميل:{" "}
            {awaitingFieldsText(detail.awaiting_fields) || "—"}. عدّاد الرد
            متوقف حتى يكملها.
          </p>
        ) : null}

        <DetailSection title="العميل والسيارة" id="customer">
          <Facts
            items={[
              {
                label: "العميل",
                value: (
                  <Link
                    href={adminHref(`/customers/${detail.customer.id}`)}
                    className="adm-ord-link"
                  >
                    {detail.customer.name}
                  </Link>
                ),
              },
              {
                label: "الجوال",
                value: (
                  <span className="t-data" dir="ltr">
                    {detail.customer.phone}
                  </span>
                ),
              },
              { label: "السيارة", value: detail.vehicle_label || null },
              {
                label: "رقم الهيكل",
                value: detail.vin ? (
                  <span>
                    <span className="t-data" dir="ltr">
                      {detail.vin}
                    </span>
                    {vinIssue ? (
                      <span className="adm-ord-warn"> — {vinIssue}</span>
                    ) : null}
                  </span>
                ) : detail.has_istimara ? (
                  "صورة الاستمارة مرفوعة"
                ) : null,
              },
              ...(detail.customer.blocked
                ? [{ label: "الحساب", value: <Chip tone="dashed">محظور</Chip> }]
                : []),
            ]}
          />
        </DetailSection>

        <DetailSection title="الطلب" id="request">
          <Facts
            items={[
              { label: "الخدمة", value: detail.service_label || null },
              {
                label: "طريقة الاستلام",
                value: detail.fulfillment
                  ? FULFILLMENT_LABELS[detail.fulfillment]
                  : null,
              },
              {
                label: slot
                  ? detail.approved_date
                    ? "الموعد المعتمد"
                    : "الموعد المطلوب"
                  : "الموعد",
                value: slot
                  ? `${formatDay(slot)}${slotTime ? ` ${slotTime}` : ""}`
                  : null,
              },
              { label: "المصدر", value: originName },
              { label: "المدينة", value: detail.city_name },
              {
                label: "العنوان",
                value: detail.address
                  ? `${detail.address.recipient}${detail.address.line ? ` — ${detail.address.line}` : ""}`
                  : null,
              },
              { label: "الوعد", value: promise },
              ...detail.details
                .filter(
                  (d) =>
                    ![
                      "المسافة",
                      "السائق",
                      "جوال السائق",
                      "لوحة السطحة",
                    ].includes(d.label),
                )
                .map((d) => ({ label: d.label, value: d.value })),
            ]}
          />
          <RequestServices
            request={{
              service_key: detail.service_key,
              service_label: detail.service_label,
              services: detail.services,
              problem_text: detail.problem_text,
            }}
            variant="facts"
          />
          {detail.notes_text ? (
            <p className="adm-ord-customer-note">
              ملاحظة العميل: {detail.notes_text}
            </p>
          ) : null}
        </DetailSection>

        <OrderItems
          items={detail.items}
          removed={detail.removed_items}
          priceRequests={detail.price_requests}
          stage={detail.stage}
          kind={detail.kind}
          isLeader={isLeader}
          canApprove={can(session, "approve") || isLeader}
          canMatch={can(session, "approve") || can(session, "ship") || isLeader}
        />

        <DetailSection title="الحساب" id="totals">
          <Facts
            items={[
              {
                label: "مجموع البنود",
                value: (
                  <Money value={detail.items_subtotal} leader={isLeader} />
                ),
              },
              {
                label: "رسوم الشحن",
                value:
                  detail.fulfillment === "ship" || detail.shipping_fee ? (
                    <Money value={detail.shipping_fee} leader={isLeader} />
                  ) : null,
              },
              ...(detail.discount_amount
                ? [
                    {
                      label: "الخصم",
                      value: (
                        <Money
                          value={detail.discount_amount}
                          leader={isLeader}
                        />
                      ),
                    },
                  ]
                : []),
              {
                label: "الإجمالي",
                value: <Money value={detail.total} leader={isLeader} />,
              },
              ...(detail.amount != null
                ? [
                    {
                      label:
                        detail.payment_type === "deposit"
                          ? `المطلوب (عربون ${detail.deposit_percent ?? ""}%)`
                          : "المطلوب",
                      value: <Money value={detail.amount} leader={isLeader} />,
                    },
                  ]
                : []),
              ...(detail.paid_net > 0
                ? [
                    {
                      label: "المدفوع",
                      value: (
                        <span className="t-data">
                          {formatSar(detail.paid_net)} ر.س
                        </span>
                      ),
                    },
                  ]
                : []),
            ]}
          />
          {detail.payments.length > 0 ? (
            <ul className="adm-ord-notes" aria-label="الدفعات">
              {detail.payments.map((p) => (
                <li key={p.id}>
                  <p>
                    <Chip tone={p.kind === "refund" ? "dashed" : "accent"}>
                      {p.kind === "refund" ? "استرداد" : "دفعة"}
                    </Chip>{" "}
                    <b className="t-data">{formatSar(p.amount)} ر.س</b> ·{" "}
                    {PAYMENT_METHOD_NAMES[p.method]}
                    {p.reference ? (
                      <span className="t-data" dir="ltr">
                        {" "}
                        · {p.reference}
                      </span>
                    ) : null}
                  </p>
                  <p className="muted">
                    {formatDayTime(p.at)}
                    {p.note ? ` · ${p.note}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
          {detail.invoice || detail.document ? (
            <div className="adm-ord-docs">
              {detail.invoice ? (
                <>
                  <Link
                    href={adminHref(`/invoices/${detail.invoice.id}`)}
                    className="btn btn-secondary"
                  >
                    اطبع الفاتورة {detail.invoice.number}
                  </Link>
                  <a
                    href={`/invoice/${detail.invoice.token}`}
                    className="adm-ord-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    الرابط العام للفاتورة
                  </a>
                </>
              ) : null}
              {detail.document ? (
                <>
                  <span className="t-data" dir="ltr">
                    {detail.document.number}
                  </span>
                  <a
                    href={`/verify/${detail.document.token}`}
                    className="adm-ord-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    وثيقة الصيانة: رابط التحقق
                  </a>
                </>
              ) : null}
            </div>
          ) : null}
          {detail.stage === "delivered" &&
          !detail.document &&
          !documentApplies(detail.kind, detail.fulfillment) &&
          detail.kind !== "tow" ? (
            <p className="hint">
              القطعة المشحونة أو المستلمة بفاتورة فيها الضمان، بلا وثيقة صيانة.
            </p>
          ) : null}
        </DetailSection>

        {detail.kind === "tow" ? (
          <TowPanel
            requestId={detail.id}
            bands={towBands}
            info={{
              band: towBands.find((b) => b.label === towBandLabel)?.key ?? null,
              distance: towBandLabel,
              driver_name: towDetail("السائق"),
              driver_phone: towDetail("جوال السائق"),
              plate: towDetail("لوحة السطحة"),
            }}
            scope={towScopeLine(site)}
            editable={
              detail.stage !== "delivered" &&
              detail.stage !== "cancelled" &&
              (can(session, "approve") || isLeader)
            }
          />
        ) : null}

        <MessagePanel
          requestId={detail.id}
          choices={choices}
          log={detail.notifications}
          canStartPaymentWindow={
            detail.stage === "confirmed" &&
            detail.payment_type !== "cash" &&
            detail.payment_status !== "paid" &&
            (detail.payment_link_sent_at === null ||
              detail.payment_status === "expired")
          }
          paymentLinkSentAt={detail.payment_link_sent_at}
        />

        <DiscountList
          discounts={detail.discounts}
          isLeader={isLeader}
          code={detail.code}
        />
        <NotesPanel requestId={detail.id} notes={detail.notes} />
      </DetailLayout>
    </>
  );
}
