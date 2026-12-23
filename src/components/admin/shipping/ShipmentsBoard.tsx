"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { markCheckedAction } from "@/lib/actions/admin/shipping";
import type { ShipmentListRow } from "@/lib/db/admin/shipping";
import { riyadhDate } from "@/lib/domain/working-hours";
import { Chip } from "../kit/Chip";
import { DataTable, type DataTableColumn } from "../kit/DataTable";
import { EmptyState } from "../kit/EmptyState";
import { StatCard, StatGrid } from "../kit/StatCard";
import { useToast } from "../kit/Toast";
import { formatDayTime, formatDay } from "../kit/time";
import { useAdminHref } from "../shell/AdminHref";
import { SHIPMENT_KIND_LABELS, SHIPMENT_STATUS_TONE, shipmentStatusLabel } from "./labels";

const FINAL = new Set(["delivered", "returned", "lost"]);

/** هل هي في طابور «راجع التتبع اليوم»: مفتوحة ولم تُراجَع اليوم، أو راكدة، أو نقل مدن فات موعده */
function needsReviewToday(row: ShipmentListRow, today: string): boolean {
  if (FINAL.has(row.status)) return false;
  if (row.stale || row.freight_overdue) return true;
  return !row.last_checked_at || riyadhDate(row.last_checked_at) !== today;
}

function reviewReason(row: ShipmentListRow): string {
  if (row.freight_overdue) return "فات موعد وصولها المتوقع، تواصل مع مكتب نقل المدن";
  if (row.stale) return "بلا حركة منذ أيام: بلّغ الناقل";
  return row.last_checked_at ? "آخر مراجعة قبل اليوم" : "ما راجعتها بعد";
}

export function ShipmentsBoard({ rows, nowIso }: { rows: ShipmentListRow[]; nowIso: string }) {
  const href = useAdminHref();
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const today = riyadhDate(nowIso);
  const queue = useMemo(() => rows.filter((r) => needsReviewToday(r, today)), [rows, today]);
  const open = rows.filter((r) => !FINAL.has(r.status)).length;
  const stale = rows.filter((r) => r.stale).length;
  const overdue = rows.filter((r) => r.freight_overdue).length;

  function checked(id: string) {
    setBusy(id);
    start(async () => {
      const res = await markCheckedAction({ shipment_id: id });
      setBusy(null);
      if (res.ok) {
        toast.show({ message: "سجّلنا مراجعة التتبع", tone: "success" });
        router.refresh();
      } else toast.show({ message: res.error, tone: "error" });
    });
  }

  const columns: DataTableColumn<ShipmentListRow>[] = [
    {
      key: "order",
      header: "الطلب",
      card: "title",
      sortValue: (r) => r.order_code ?? "",
      cell: (r) => (
        <span>
          <span className="num">{r.order_code ?? "تموين"}</span>
          <span className="adm-cell-sub">{r.customer_name ?? SHIPMENT_KIND_LABELS[r.kind]}</span>
        </span>
      ),
    },
    {
      key: "status",
      header: "الحالة",
      card: "badge",
      sortValue: (r) => r.status,
      cell: (r) => <Chip tone={SHIPMENT_STATUS_TONE[r.status]}>{shipmentStatusLabel(r.status)}</Chip>,
    },
    { key: "city", header: "المدينة", card: "meta", sortValue: (r) => r.city_name ?? "", cell: (r) => r.city_name ?? "—" },
    {
      key: "carrier",
      header: "الناقل ورقم التتبع",
      card: "sub",
      cell: (r) => (
        <span>
          {r.carrier_name ?? "—"}
          {r.tracking_number ? <span className="adm-cell-sub num" dir="ltr">{r.tracking_number}</span> : null}
        </span>
      ),
    },
    {
      key: "expected",
      header: "الوصول المتوقع",
      card: "meta",
      sortValue: (r) => r.expected_at ?? "",
      cell: (r) => (r.expected_at ? formatDay(r.expected_at) : "—"),
    },
    {
      key: "flags",
      header: "تنبيه",
      card: "meta",
      cell: (r) => (
        <span className="adm-chips-inline">
          {r.freight_overdue ? <Chip tone="spec">فات موعد الوصول</Chip> : null}
          {r.stale ? <Chip tone="wait">بلا حركة</Chip> : null}
          {r.needs_attention ? <Chip tone="spec">تحتاج تدخل</Chip> : null}
        </span>
      ),
    },
  ];

  return (
    <>
      <StatGrid label="ملخص الشحن">
        <StatCard label="شحنات جارية" value={open} />
        <StatCard label="راجع التتبع اليوم" value={queue.length} tone={queue.length ? "live" : "default"} hint={queue.length ? "في الطابور تحت" : "ما فيه شيء اليوم"} />
        <StatCard label="بلا حركة أيام" value={stale} />
        <StatCard label="نقل مدن فات موعده" value={overdue} />
      </StatGrid>

      <section className="adm-sh-queue" aria-labelledby="sh-queue-h">
        <h2 id="sh-queue-h" className="adm-sh-h2">
          راجع التتبع اليوم
        </h2>
        {queue.length === 0 ? (
          <EmptyState compact icon="check" heading={3} title="راجعت كل شيء اليوم">
            أي شحنة جديدة أو راكدة تظهر هنا. افتح «أنشئ الشحنة» من صفحة الطلب بعد دفعه ومطابقة قطعه.
          </EmptyState>
        ) : (
          <ul className="adm-sh-queue-list">
            {queue.map((r) => (
              <li key={r.id} className="adm-sh-queue-item">
                <div className="adm-sh-queue-main">
                  <Link href={href(`/shipping/${r.id}`)} className="adm-sh-queue-title">
                    <span className="num">{r.order_code ?? "تموين"}</span> · {r.carrier_name ?? "ناقل"}
                  </Link>
                  <span className="adm-cell-sub">{reviewReason(r)}</span>
                  <span className="adm-cell-sub">
                    {r.last_checked_at ? `آخر مراجعة: ${formatDayTime(r.last_checked_at)}` : "ما راجعتها بعد"}
                  </span>
                </div>
                <div className="adm-sh-queue-actions">
                  {r.tracking_link ? (
                    <a className="btn btn-secondary" href={r.tracking_link} target="_blank" rel="noopener noreferrer">
                      افتح تتبع الناقل
                    </a>
                  ) : (
                    <span className="adm-cell-sub">ما فيه رابط تتبع: أضفه من صفحة الشحنة</span>
                  )}
                  <button type="button" className="btn btn-primary" onClick={() => checked(r.id)} disabled={pending && busy === r.id} aria-busy={pending && busy === r.id}>
                    راجعت التتبع
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sh-all-h">
        <h2 id="sh-all-h" className="adm-sh-h2">
          كل الشحنات
        </h2>
        <DataTable<ShipmentListRow>
          id="shipments"
          caption="قائمة الشحنات"
          rows={rows}
          rowKey={(r) => r.id}
          columns={columns}
          rowHref={(r) => href(`/shipping/${r.id}`)}
          rowLabel={(r) => `شحنة ${r.order_code ?? "تموين"}`}
          search={{
            label: "ابحث في الشحنات",
            placeholder: "رمز الطلب أو العميل أو رقم التتبع",
            match: (r, q) => [r.order_code, r.customer_name, r.tracking_number, r.carrier_name, r.city_name].some((v) => (v ?? "").toLowerCase().includes(q)),
          }}
          filters={[
            {
              key: "status",
              label: "الحالة",
              chips: [
                { key: "open", label: "جارية", test: (r) => !FINAL.has(r.status) },
                { key: "problem", label: "تعذّرت أو ضاعت", test: (r) => r.status === "failed" || r.status === "lost" },
                { key: "done", label: "منتهية", test: (r) => FINAL.has(r.status) },
              ],
            },
          ]}
          empty={
            <EmptyState icon="truck" title="ما فيه شحنات بعد">
              بعد اعتماد طلب توصيل ودفعه ومطابقة قطعه، افتح الطلب واضغط «أنشئ الشحنة»: الناقل ورقم التتبع، والكراتين بأوزانها، وصورها الثلاث.
            </EmptyState>
          }
        />
      </section>
    </>
  );
}
