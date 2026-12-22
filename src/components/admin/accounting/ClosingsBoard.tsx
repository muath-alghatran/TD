"use client";

import { useState } from "react";
import { Chip } from "@/components/admin/kit/Chip";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/admin/kit/DataTable";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { approveCashClosingAction } from "@/lib/actions/admin/accounting";
import type { ClosingRow } from "@/lib/db/admin/accounting";
import { cashDiff, sar } from "./model";
import { useRun } from "./use-run";

const STATUS = {
  submitted: { tone: "wait" as const, label: "بانتظار اعتمادك" },
  approved: { tone: "ok" as const, label: "معتمد" },
  missing: { tone: "live" as const, label: "ما أرسل إغلاقاً" },
};

/**
 * إغلاقات الكاش اليومية للقائد (برومت v3.0 §5.8): لكل مشرف ويوم المعدود مقابل النظام والفرق ظاهر، والمرسل
 * يعتمده القائد بتأكيد يقول الرقمين، ويثبّت النظام لحظة الاعتماد. أيام فيها كاش بلا إغلاق تظهر بحالتها
 * (ما أرسل إغلاقاً) لتتابعها مع المشرف.
 */
export function ClosingsBoard({ rows }: { rows: ClosingRow[] }) {
  const run = useRun();
  const [target, setTarget] = useState<ClosingRow | null>(null);

  const columns: DataTableColumn<ClosingRow>[] = [
    { key: "day", header: "اليوم", card: "title", sortValue: (r) => r.day, cell: (r) => <span className="t-data">{r.day}</span> },
    { key: "staff", header: "المشرف", card: "sub", sortValue: (r) => r.staff_name, cell: (r) => r.staff_name },
    { key: "system", header: "النظام", numeric: true, sortValue: (r) => r.system, cell: (r) => <span className="t-data">{sar(r.system)}</span> },
    { key: "counted", header: "المعدود", numeric: true, sortValue: (r) => r.counted, cell: (r) => <span className="t-data">{r.counted === null ? "—" : sar(r.counted)}</span> },
    {
      key: "diff",
      header: "الفرق",
      sortValue: (r) => (r.counted === null ? null : r.counted - r.system),
      cell: (r) => {
        if (r.counted === null) return <span className="acc-dim">—</span>;
        const d = cashDiff(r.counted, r.system);
        return <span className={`acc-diff-txt is-${d.tone}`}>{d.text}</span>;
      },
    },
    { key: "note", header: "ملاحظة", card: "meta", cell: (r) => r.note ?? <span className="acc-dim">—</span> },
    { key: "status", header: "الحالة", card: "badge", cell: (r) => <Chip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Chip> },
    {
      key: "act",
      header: "الإجراء",
      card: "action",
      hideHeader: true,
      cell: (r) =>
        r.status === "submitted" ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setTarget(r)}>
            اعتمد الإغلاق
          </button>
        ) : null,
    },
  ];

  const d = target && target.counted !== null ? cashDiff(target.counted, target.system) : null;
  return (
    <>
      <DataTable
        id="acc-closings"
        caption="إغلاقات الكاش اليومية"
        rows={rows}
        rowKey={(r) => `${r.staff_id}|${r.day}`}
        columns={columns}
        rowTone={(r) => (r.status === "submitted" || r.status === "missing" ? "live" : null)}
        filters={[
          {
            key: "status",
            label: "الحالة",
            chips: [
              { key: "submitted", label: "بانتظار اعتمادك", test: (r) => r.status === "submitted" },
              { key: "missing", label: "بلا إغلاق", test: (r) => r.status === "missing" },
              { key: "approved", label: "معتمد", test: (r) => r.status === "approved" },
              { key: "diff", label: "فيه فرق", test: (r) => r.counted !== null && r.counted !== r.system },
            ],
          },
        ]}
        empty={
          <EmptyState icon="banknote" title="ما فيه إغلاقات بهذا المدى">
            المشرف يكتب المعدود آخر اليوم من «إغلاق كاش اليوم» فيصلك هنا لتعتمده.
          </EmptyState>
        }
      />
      <ConfirmDialog
        open={target !== null}
        onClose={() => setTarget(null)}
        title={target ? `اعتماد إغلاق ${target.staff_name} ليوم ${target.day}` : "اعتماد الإغلاق"}
        details={
          target
            ? [
                `المعدود ${sar(target.counted)}، والنظام يحسب الحين من مدفوعاته كاش فيثبّت رقمه لحظة الاعتماد`,
                d ? `الفرق المعروض الحين: ${d.text}` : "",
                "بعد الاعتماد يُقفل الإغلاق ولا يعدّله المشرف",
              ].filter(Boolean)
            : []
        }
        confirmLabel="اعتمد الإغلاق"
        onConfirm={() => (target ? run(() => approveCashClosingAction({ closing_id: target.id }), `اعتمدت إغلاق ${target.staff_name}`) : null)}
      />
    </>
  );
}
