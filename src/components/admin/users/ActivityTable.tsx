"use client";

import { DataTable, type DataTableColumn } from "@/components/admin/kit/DataTable";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { formatDayTime } from "@/components/admin/kit/time";
import type { ActivityEntry } from "@/lib/db/admin/users";
import { actionLabel, changedFields, entityLabel } from "./activity-format";

function Changes({ row }: { row: ActivityEntry }) {
  const changes = changedFields(row.before, row.after);
  if (changes.length === 0) return <p className="adm-ppl-sub">ما فيه تفاصيل مسجّلة لهذا الفعل.</p>;
  return (
    <table className="adm-changes">
      <caption className="visually-hidden">القيم قبل وبعد</caption>
      <thead>
        <tr>
          <th scope="col">الحقل</th>
          <th scope="col">قبل</th>
          <th scope="col">بعد</th>
        </tr>
      </thead>
      <tbody>
        {changes.map((c) => (
          <tr key={c.field}>
            <th scope="row" className="t-data" dir="ltr">
              {c.field}
            </th>
            <td>{c.before}</td>
            <td>{c.after}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** سجل النشاط (برومت v3.0 §5.9): كل كتابة بالفاعل والوقت، وفتح الصف يعرض القيمة قبل وبعد. الفلاتر والصفحة في الرابط */
export function ActivityTable({ rows, filtered }: { rows: readonly ActivityEntry[]; filtered: boolean }) {
  const columns: DataTableColumn<ActivityEntry>[] = [
    { key: "at", header: "الوقت", card: "sub", cell: (r) => <time dateTime={r.at}>{formatDayTime(r.at)}</time> },
    { key: "actor", header: "الفاعل", card: "meta", cell: (r) => r.actor_name },
    { key: "action", header: "الفعل", card: "title", cell: (r) => actionLabel(r.action) },
    {
      key: "entity",
      header: "على",
      card: "meta",
      cell: (r) => (
        <>
          {entityLabel(r.entity)}
          {r.entity_id ? (
            <span className="adm-cell-sub t-data" dir="ltr">
              {r.entity_id.length > 18 ? `${r.entity_id.slice(0, 8)}…` : r.entity_id}
            </span>
          ) : null}
        </>
      ),
    },
  ];
  return (
    <DataTable
      id="activity"
      caption="سجل النشاط"
      rows={rows}
      rowKey={(r) => String(r.id)}
      rowLabel={(r) => `${actionLabel(r.action)} ${r.actor_name}`}
      expand={(r) => <Changes row={r} />}
      columns={columns}
      views={false}
      empty={
        filtered ? (
          <EmptyState icon="activity" title="ما فيه أفعال بهذي الفلاتر" compact>
            وسّع التاريخ أو امسح الفلاتر.
          </EmptyState>
        ) : (
          <EmptyState icon="activity" title="السجل فاضي" compact>
            كل كتابة في اللوحة (أسعار، طلبات، مشرفون، إعدادات) تظهر هنا بفاعلها وقيمتها قبل وبعد.
          </EmptyState>
        )
      }
    />
  );
}
