"use client";

import { Chip } from "@/components/admin/kit/Chip";
import { DataTable, type DataTableColumn } from "@/components/admin/kit/DataTable";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { formatDayTime } from "@/components/admin/kit/time";
import { STAFF_ROLE_LABELS, type GrantablePermission, type StaffRole } from "@/lib/domain/permissions";

export interface StaffRowView {
  id: string;
  username: string;
  display_name: string;
  role: StaffRole;
  active: boolean;
  must_change_password: boolean;
  mfa_required: boolean;
  last_login_at: string | null;
  permissions: readonly GrantablePermission[];
}

function statusChip(s: StaffRowView) {
  if (!s.active) return <Chip tone="dashed">معطّل</Chip>;
  if (s.must_change_password) return <Chip tone="outline">ينتظر أول دخول</Chip>;
  return <Chip tone="neutral">نشط</Chip>;
}

/** المشرفون (برومت v3.0 §5.9): كل حساب بدوره وحالته وتطبيق التحقق وآخر دخول، وفتح الصف يفتح صلاحياته وجلساته */
export function StaffTable({ rows, grantableCount }: { rows: readonly StaffRowView[]; grantableCount: number }) {
  const columns: DataTableColumn<StaffRowView>[] = [
    {
      key: "name",
      header: "الموظف",
      card: "title",
      cell: (s) => (
        <>
          <b>{s.display_name}</b>
          <span className="adm-cell-sub t-data" dir="ltr">
            {s.username}
          </span>
        </>
      ),
      sortValue: (s) => s.display_name,
    },
    { key: "role", header: "الدور", card: "meta", cell: (s) => STAFF_ROLE_LABELS[s.role] },
    {
      key: "perms",
      header: "الصلاحيات",
      card: "meta",
      cell: (s) => (s.role === "supervisor" ? `${s.permissions.length} من ${grantableCount}` : s.role === "leader" ? "كلها" : "مهامه فقط"),
    },
    { key: "mfa", header: "تطبيق التحقق", card: "meta", cell: (s) => (s.mfa_required ? "مفروض" : "غير مفروض") },
    { key: "last", header: "آخر دخول", card: "meta", cell: (s) => (s.last_login_at ? formatDayTime(s.last_login_at) : "ما دخل بعد"), sortValue: (s) => s.last_login_at ?? "" },
    { key: "state", header: "الحالة", card: "badge", cell: statusChip },
  ];
  return (
    <DataTable
      id="staff"
      caption="الموظفون"
      rows={rows}
      rowKey={(s) => s.id}
      rowLabel={(s) => s.display_name}
      rowHref={(s) => `/users/${s.id}`}
      rowTone={(s) => (s.active ? null : "muted")}
      columns={columns}
      empty={
        <EmptyState icon="userCog" title="ما فيه مشرفون بعد" compact>
          اضغط «أضف مشرفاً»، واكتب اسم مستخدمه، وتولّد له كلمة مرور مؤقتة تسلّمها بنفسك. أول دخول له يطلب تغييرها، وأفعاله تظهر في سجل النشاط.
        </EmptyState>
      }
    />
  );
}
