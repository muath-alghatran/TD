import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { CreateStaff } from "@/components/admin/users/CreateStaff";
import { StaffTable } from "@/components/admin/users/StaffTable";
import { UsersTabs } from "@/components/admin/users/UsersTabs";
import { loadStaffMembers } from "@/lib/db/admin/users";
import { GRANTABLE_PERMISSIONS } from "@/lib/domain/permissions";

const SECTION = sectionByKey("users");

export const metadata: Metadata = { title: SECTION.label };

/** المستخدمون والصلاحيات والمراقبة (برومت v3.0 §5.9، للقائد وحده): حسابات المشرفين ومصفوفة صلاحياتهم */
export default async function UsersPage() {
  const { db } = await requireSection("users");
  const staff = await loadStaffMembers(db);
  return (
    <>
      <PageHeader
        title={SECTION.label}
        description="أنشئ حساب مشرف بكلمة مرور مؤقتة، وحدّد صلاحياته، وافرض عليه تطبيق التحقق. افتح الموظف لصلاحياته وجلساته وإخراجه من أجهزته."
      />
      <UsersTabs current="staff" />
      <div className="adm-ppl-toolbar">
        <CreateStaff />
      </div>
      <StaffTable
        grantableCount={GRANTABLE_PERMISSIONS.length}
        rows={staff.map((s) => ({
          id: s.id,
          username: s.username,
          display_name: s.display_name,
          role: s.role,
          active: s.active,
          must_change_password: s.must_change_password,
          mfa_required: s.mfa_required,
          last_login_at: s.last_login_at,
          permissions: s.permissions,
        }))}
      />
    </>
  );
}
