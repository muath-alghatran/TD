/**
 * من يرى أي قسم (برومت v3.0 §5.1 و§5.9): القسم الذي ليس للمستخدم صلاحيته لا يظهر له. القاعدة نفسها
 * من src/lib/domain/permissions.ts (القائد كل الصلاحيات، والمشرف ما مُنح من القابلة للمنح فقط،
 * والمندوب لا شيء منها)، والخادم يتحقق مرة ثانية في كل صفحة (requireSection في guard.ts) وفي كل
 * دالة كتابة وRLS: إخفاء القسم تنظيم للواجهة لا حماية.
 */
import { hasPermission, STAFF_ROLE_LABELS, type StaffRole } from "@/lib/domain/permissions";
import { ADMIN_SECTIONS, sectionByKey, type AdminSection, type AdminSectionKey, type ShellStaff } from "./sections";

type StaffLike = Pick<ShellStaff, "role" | "permissions"> | null | undefined;

function isRole(role: unknown): role is StaffRole {
  return typeof role === "string" && Object.prototype.hasOwnProperty.call(STAFF_ROLE_LABELS, role);
}

export function canSeeSection(staff: StaffLike, section: AdminSection | AdminSectionKey): boolean {
  if (!staff || !isRole(staff.role)) return false;
  const { access } = typeof section === "string" ? sectionByKey(section) : section;
  switch (access.kind) {
    case "staff":
      return true;
    case "desk":
      return staff.role === "leader" || staff.role === "supervisor";
    case "leader":
      return staff.role === "leader";
    case "any": {
      // الجلسة نشطة وصالحة: requireStaff تحققت منها قبل أن تصل هنا
      const principal = { role: staff.role, active: true, permissions: staff.permissions };
      return access.permissions.some((key) => hasPermission(principal, key));
    }
  }
}

/** أقسام الموظف بترتيب البرومت */
export function visibleSections(staff: StaffLike): AdminSection[] {
  return ADMIN_SECTIONS.filter((section) => canSeeSection(staff, section));
}

/** اسم الدور للعرض: القائد، المشرف، المندوب */
export function roleLabel(role: StaffRole): string {
  return STAFF_ROLE_LABELS[role] ?? role;
}
