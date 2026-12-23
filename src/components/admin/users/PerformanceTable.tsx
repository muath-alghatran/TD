"use client";

import { Chip } from "@/components/admin/kit/Chip";
import { DataTable, type DataTableColumn } from "@/components/admin/kit/DataTable";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { STAFF_ROLE_LABELS } from "@/lib/domain/permissions";
import { minutesText, type StaffPerformance } from "./performance";

/**
 * أداء المشرفين (برومت v3.0 §5.9): الطلبات التي عالجها كل موظف، ومتوسط وقت الاعتماد مقابل وعد الرد
 * (12 ساعة بقاعدة الدوام)، والإلغاءات، وطلبات الخصم وقراراتها. القائد وحده.
 */
export function PerformanceTable({ rows, promiseHours }: { rows: readonly StaffPerformance[]; promiseHours: number }) {
  const columns: DataTableColumn<StaffPerformance>[] = [
    {
      key: "name",
      header: "الموظف",
      card: "title",
      cell: (p) => (
        <>
          <b>{p.display_name}</b>
          <span className="adm-cell-sub">{STAFF_ROLE_LABELS[p.role]}</span>
        </>
      ),
      sortValue: (p) => p.display_name,
    },
    { key: "handled", header: "طلبات عالجها", card: "meta", numeric: true, cell: (p) => p.handled, sortValue: (p) => p.handled },
    { key: "approvals", header: "اعتمادات", card: "meta", numeric: true, cell: (p) => p.approvals, sortValue: (p) => p.approvals },
    { key: "avg", header: "متوسط الاعتماد", card: "meta", cell: (p) => minutesText(p.avg_approval_minutes), sortValue: (p) => p.avg_approval_minutes },
    {
      key: "promise",
      header: `ضمن وعد ${promiseHours} ساعة`,
      card: "badge",
      cell: (p) =>
        p.on_time_percent == null ? (
          <span className="adm-ppl-sub">—</span>
        ) : (
          <Chip tone={p.late > 0 ? "outline" : "neutral"}>
            {p.on_time_percent}% ({p.on_time} من {p.approvals})
          </Chip>
        ),
      sortValue: (p) => p.on_time_percent,
    },
    { key: "cancelled", header: "إلغاءات", card: "meta", numeric: true, cell: (p) => p.cancelled, sortValue: (p) => p.cancelled },
    { key: "discount", header: "طلبات خصم", card: "meta", numeric: true, cell: (p) => p.discount_requested, sortValue: (p) => p.discount_requested },
    { key: "decided", header: "قرارات خصم", card: "meta", numeric: true, cell: (p) => p.discount_decided, sortValue: (p) => p.discount_decided },
  ];
  return (
    <DataTable
      id="performance"
      caption="أداء المشرفين"
      rows={rows}
      rowKey={(p) => p.staff_id}
      rowLabel={(p) => p.display_name}
      columns={columns}
      views={false}
      empty={
        <EmptyState icon="barChart" title="ما فيه موظفون بعد" compact>
          أضف مشرفاً من «المشرفون والصلاحيات»، وأداءه يظهر هنا بعد أول طلب يعالجه.
        </EmptyState>
      }
    />
  );
}
