"use client";

import { attentionText } from "@/components/admin/shipping/labels";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { Chip, type ChipTone } from "@/components/admin/kit/Chip";
import { CountdownBadge } from "@/components/admin/kit/CountdownBadge";
import {
  DataTable,
  type DataTableColumn,
  type FilterGroupDef,
  type TableState,
} from "@/components/admin/kit/DataTable";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { LockedValue } from "@/components/admin/kit/LockedValue";
import { useAdminHref } from "@/components/admin/shell/AdminHref";
import { searchableArabic } from "@/lib/arabic-text";
import {
  FULFILLMENT_LABELS,
  KIND_LABELS,
  STAGE_TONES,
} from "@/lib/admin/orders/labels";
import {
  ORDER_QUEUES,
  orderPath,
  ordersViewPath,
  orderSearchText,
  STAGE_FILTER_GROUP,
  stateToView,
  viewToState,
  type OrderListRow,
} from "@/lib/admin/orders/views";
import { ordersVersion } from "@/lib/actions/admin/orders";
import type { DbDriver } from "@/lib/db/exec/types";
import {
  PAYMENT_STATUS_LABELS,
  STAFF_STAGE_LABELS,
} from "@/lib/domain/transitions";
import type {
  Fulfillment,
  PaymentStatus,
  RequestKind,
} from "@/lib/domain/types";
import { useLiveChanges } from "@/lib/live/use-live";
import { formatSar } from "@/lib/money";

const PAYMENT_TONES: Record<PaymentStatus, ChipTone> = {
  unpaid: "outline",
  paid: "accent",
  refunded: "dashed",
  partially_refunded: "dashed",
  expired: "dashed",
};

const GROUPS: FilterGroupDef<OrderListRow>[] = (() => {
  return [
    {
      key: STAGE_FILTER_GROUP,
      label: "المرحلة",
      chips: ORDER_QUEUES.map((q) => ({
        key: q.key,
        label: q.label,
        test: (r: OrderListRow) => q.test(r),
      })),
    },
    {
      key: "kind",
      label: "النوع",
      chips: (Object.keys(KIND_LABELS) as RequestKind[]).map((k) => ({
        key: k,
        label: KIND_LABELS[k],
        test: (r: OrderListRow) => r.kind === k,
      })),
    },
    {
      key: "payment",
      label: "حالة الدفع",
      chips: (Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[]).map(
        (p) => ({
          key: p,
          label: PAYMENT_STATUS_LABELS[p],
          test: (r: OrderListRow) => r.payment_status === p,
        }),
      ),
    },
    {
      key: "fulfillment",
      label: "طريقة الاستلام",
      chips: (Object.keys(FULFILLMENT_LABELS) as Fulfillment[]).map((f) => ({
        key: f,
        label: FULFILLMENT_LABELS[f],
        test: (r: OrderListRow) => r.fulfillment === f,
      })),
    },
    {
      key: "day",
      label: "اليوم",
      chips: [
        {
          key: "arrived",
          label: "وصل اليوم",
          test: (r: OrderListRow) => r.submitted_today,
        },
        {
          key: "slot",
          label: "موعده اليوم",
          test: (r: OrderListRow) => r.slot_today,
        },
      ],
    },
  ];
})();

/** قائمة الطلبات بكل الأنواع (برومت v3.0 §5.3): فلاتر شرائح وعروض محفوظة ومفاتيح ‎?view=‎ ثابتة، وتتحدث حياً */
export function OrdersTable({
  rows,
  driver,
  initialView,
  isLeader,
}: {
  rows: OrderListRow[];
  driver: DbDriver;
  initialView: string | null;
  isLeader: boolean;
}) {
  const router = useRouter();
  const href = useAdminHref();
  const [state, setState] = useState<TableState>(() =>
    viewToState(initialView),
  );

  useLiveChanges({
    driver,
    table: "requests",
    poll: ordersVersion,
    onChange: () => router.refresh(),
  });

  const onState = useCallback(
    (next: TableState) => {
      setState(next);
      const view = stateToView(next);
      const target = href(ordersViewPath(view));
      const current = `${window.location.pathname}${window.location.search}`;
      if (current !== target) window.history.replaceState(null, "", target);
    },
    [href],
  );

  const columns = useMemo<DataTableColumn<OrderListRow>[]>(
    () => [
      {
        key: "code",
        header: "الرمز",
        card: "title",
        width: "120px",
        sortValue: (r) => r.code,
        cell: (r) => (
          <span className="adm-ord-code t-data" dir="ltr">
            {r.code}
          </span>
        ),
      },
      {
        key: "kind",
        header: "النوع",
        card: "badge",
        width: "90px",
        sortValue: (r) => r.kind,
        cell: (r) => <Chip tone="outline">{KIND_LABELS[r.kind]}</Chip>,
      },
      {
        key: "customer",
        header: "العميل",
        card: "sub",
        sortValue: (r) => r.customer_name,
        cell: (r) => (
          <span className="adm-ord-cust">
            <span>{r.customer_name}</span>
            <span className="muted t-data" dir="ltr">
              {r.customer_phone}
            </span>
          </span>
        ),
      },
      {
        key: "vehicle",
        header: "السيارة",
        sortValue: (r) => r.vehicle_label,
        cell: (r) => r.vehicle_label || "—",
      },
      {
        key: "stage",
        header: "المرحلة",
        sortValue: (r) => r.stage,
        cell: (r) => (
          <span className="adm-ord-stage">
            <Chip
              tone={
                r.awaiting_pricing &&
                (r.stage === "requested" || r.stage === "awaiting_data")
                  ? "wait"
                  : STAGE_TONES[r.stage]
              }
            >
              {r.awaiting_pricing && r.stage === "requested"
                ? "بانتظار تسعير القائد"
                : STAFF_STAGE_LABELS[r.stage]}
            </Chip>
            {r.needs_attention ? (
              <span className="muted">{attentionText(r.needs_attention)}</span>
            ) : null}
          </span>
        ),
      },
      {
        key: "payment",
        header: "الدفع",
        sortValue: (r) => r.payment_status,
        cell: (r) => (
          <Chip tone={PAYMENT_TONES[r.payment_status]}>
            {PAYMENT_STATUS_LABELS[r.payment_status]}
          </Chip>
        ),
      },
      {
        key: "clock",
        header: "الوقت الباقي",
        sortValue: (r) =>
          r.clock?.due
            ? Date.parse(r.clock.due)
            : r.clock?.paused
              ? Number.MAX_SAFE_INTEGER - 1
              : null,
        cell: (r) =>
          r.clock ? (
            <span className="adm-ord-clock">
              <span className="muted">
                {r.clock.kind === "reply" ? "الرد" : "الدفع"}
              </span>
              <CountdownBadge
                due={r.clock.due}
                paused={r.clock.paused}
                frozenMs={r.clock.frozen_ms}
              />
            </span>
          ) : (
            <span className="muted">—</span>
          ),
      },
      {
        key: "total",
        header: "الإجمالي",
        numeric: true,
        card: "meta",
        sortValue: (r) => r.total,
        cell: (r) =>
          r.total == null ? (
            <span className="muted">بانتظار التسعير</span>
          ) : isLeader ? (
            <span className="t-data">{formatSar(r.total)} ر.س</span>
          ) : (
            <LockedValue>
              <span className="t-data">{formatSar(r.total)} ر.س</span>
            </LockedValue>
          ),
      },
    ],
    [isLeader],
  );

  return (
    <DataTable
      id="orders"
      caption="الطلبات"
      rows={rows}
      rowKey={(r) => r.id}
      rowLabel={(r) => r.code}
      columns={columns}
      filters={GROUPS}
      search={{
        label: "ابحث في الطلبات",
        placeholder: "الرمز أو العميل أو الجوال أو السيارة",
        match: (r, q) => orderSearchTextNormalized(r).includes(q),
      }}
      rowHref={(r) => orderPath(r.code)}
      rowTone={(r) =>
        r.clock &&
        !r.clock.paused &&
        r.clock.due &&
        Date.parse(r.clock.due) - Date.now() < 2 * 3_600_000
          ? "live"
          : r.stage === "cancelled" || r.stage === "delivered"
            ? "muted"
            : null
      }
      state={state}
      onStateChange={onState}
      empty={
        <EmptyState icon="clipboardList" title="ما وصلت طلبات بعد">
          أول طلب يرسله عميل من الموقع يظهر هنا خلال ثوانٍ، ومعه نوعه ومرحلته
          والوقت الباقي على وعد الرد. افتحه لتعتمده أو تطلب تسعيره من القائد.
        </EmptyState>
      }
    />
  );
}

function orderSearchTextNormalized(row: OrderListRow): string {
  return searchableArabic(orderSearchText(row));
}
