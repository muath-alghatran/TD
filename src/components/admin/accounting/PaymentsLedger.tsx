"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Chip } from "@/components/admin/kit/Chip";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/admin/kit/DataTable";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { formatDayTime } from "@/components/admin/kit/time";
import { useAdminHref } from "@/components/admin/shell/AdminHref";
import { exportPaymentsCsvAction, reconcilePaymentAction } from "@/lib/actions/admin/accounting";
import type { PaymentListRow } from "@/lib/db/admin/accounting";
import type { PaymentsFilters } from "@/lib/validation/admin/accounting";
import { CsvButton } from "./CsvButton";
import { KIND_LABEL, METHOD_LABEL, sar, signedAmount } from "./model";
import { useRun } from "./use-run";

/**
 * سجل المدفوعات والمستردات (برومت v3.0 §5.8): الوقت والطلب والنوع والطريقة والمبلغ والمرجع والموظف.
 * الفلاتر في الرابط (النموذج فوق الجدول)، والجدول يبحث داخل الصفوف المعروضة. للقائد زر «طابقتها» لكل
 * مرجع رابط يدوي (يطابقه يومياً مع كشف المزوّد)، و«طابقتها كلها» للمعروض. التصدير بالفلاتر نفسها.
 */
export function PaymentsLedger({ rows, filters, isLeader, canExport, truncated }: { rows: PaymentListRow[]; filters: PaymentsFilters; isLeader: boolean; canExport: boolean; truncated: boolean }) {
  const href = useAdminHref();
  const run = useRun();
  const router = useRouter();
  const [confirmAll, setConfirmAll] = useState(false);
  const pending = rows.filter((r) => r.kind === "payment" && r.method === "manual_link" && !r.reconciled_at);

  async function reconcile(row: PaymentListRow, matched: boolean) {
    return run(
      () => reconcilePaymentAction({ payment_id: row.id, matched }),
      matched ? `طابقت المرجع ${row.reference ?? ""} مع كشف المزوّد` : "أزلت علامة «طوبق»",
      undefined,
      {
        onUndo: async () => {
          await reconcilePaymentAction({ payment_id: row.id, matched: !matched });
          router.refresh();
        },
      },
    );
  }

  const columns: DataTableColumn<PaymentListRow>[] = [
    { key: "at", header: "الوقت", card: "sub", sortValue: (r) => r.at, cell: (r) => <span className="t-data">{formatDayTime(r.at)}</span> },
    {
      key: "code",
      header: "الطلب",
      card: "title",
      sortValue: (r) => r.request_code,
      cell: (r) => (
        <Link href={href(`/orders/${encodeURIComponent(r.request_code)}`)} className="t-data" translate="no">
          {r.request_code}
        </Link>
      ),
    },
    { key: "kind", header: "النوع", card: "badge", cell: (r) => <Chip tone={r.kind === "refund" ? "wait" : "neutral"}>{KIND_LABEL[r.kind]}</Chip> },
    { key: "method", header: "الطريقة", cell: (r) => METHOD_LABEL[r.method] },
    {
      key: "amount",
      header: "المبلغ",
      numeric: true,
      sortValue: (r) => signedAmount(r),
      cell: (r) => (
        <span className="t-data">
          {r.kind === "refund" ? "−" : ""}
          {sar(r.amount)}
        </span>
      ),
    },
    { key: "ref", header: "المرجع", cell: (r) => (r.reference ? <span className="t-data" dir="ltr" translate="no">{r.reference}</span> : <span className="acc-dim">—</span>) },
    { key: "actor", header: "الموظف", cell: (r) => r.actor_name ?? "—" },
    {
      key: "matched",
      header: "طوبق",
      card: "action",
      cell: (r) => {
        if (r.method !== "manual_link" || r.kind !== "payment") return <span className="acc-dim">—</span>;
        if (r.reconciled_at)
          return (
            <span className="acc-matched">
              <Chip tone="ok" icon="circleCheck">
                طوبق{r.reconciled_by_name ? ` (${r.reconciled_by_name})` : ""}
              </Chip>
              {isLeader ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void reconcile(r, false)}>
                  أزل العلامة
                </button>
              ) : null}
            </span>
          );
        return isLeader ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void reconcile(r, true)}>
            طابقتها مع الكشف
          </button>
        ) : (
          <Chip tone="wait">بانتظار القائد</Chip>
        );
      },
    },
  ];

  return (
    <>
      <DataTable
        id="acc-payments"
        caption="سجل المدفوعات والمستردات"
        rows={rows}
        rowKey={(r) => r.id}
        columns={columns}
        views={false}
        search={{ label: "ابحث في السجل", placeholder: "رمز الطلب أو المرجع أو الموظف", match: (r, q) => `${r.request_code} ${r.reference ?? ""} ${r.actor_name ?? ""}`.toLowerCase().includes(q) }}
        toolbar={
          <>
            {isLeader && pending.length > 0 ? (
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmAll(true)}>
                طابقتها كلها ({pending.length.toLocaleString("en-US")})
              </button>
            ) : null}
            {canExport ? <CsvButton label="صدّر CSV" run={() => exportPaymentsCsvAction(filters)} /> : null}
          </>
        }
        empty={
          <EmptyState icon="banknote" title="ما فيه مدفوعات بهذي الفلاتر">
            غيّر المدى أو الطريقة من الفلاتر فوق. أي دفعة يؤكدها المشرف من الطلب تظهر هنا بوقتها ومرجعها.
          </EmptyState>
        }
        footer={truncated ? <p className="acc-note">المعروض أول 2000 صف. ضيّق المدى لترى الباقي.</p> : undefined}
      />
      <ConfirmDialog
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        title="مطابقة كل المراجع المعروضة"
        details={[
          `تُوضع علامة «طوبق» على ${pending.length.toLocaleString("en-US")} دفعة رابط يدوي بمجموع ${sar(pending.reduce((n, r) => n + r.amount, 0))}`,
          "اتأكد إن كل مرجع موجود في كشف مزوّد الدفع بنفس المبلغ قبل ما تكمل",
          "تقدر تزيل العلامة من أي صف بعدها",
        ]}
        confirmLabel="طابقتها كلها"
        onConfirm={async () => {
          for (const r of pending) {
            const error = await reconcile(r, true);
            if (error) return error;
          }
          return null;
        }}
      />
    </>
  );
}
