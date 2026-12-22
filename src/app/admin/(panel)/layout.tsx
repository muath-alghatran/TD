import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { LiveBell } from "@/components/admin/live/LiveBell";
import { ADMIN_SEARCH_SOURCES } from "@/components/admin/search/sources";
import { visibleSections } from "@/components/admin/shell/access";
import { AdminShell } from "@/components/admin/shell/AdminShell";
import { NAV_PREF_COOKIE, parseNavPref } from "@/components/admin/shell/nav-pref";
import { adminBase } from "@/components/admin/shell/surface";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { staffSignOut } from "@/lib/actions/auth";
import { dbDriver } from "@/lib/db/driver";
import { requireStaff } from "@/lib/db/session";

/**
 * هيكل اللوحة لكل الأقسام (برومت v3.0 §5.1): جلسة موظف جاهزة (requireStaff يعيد للدخول أو تطبيق
 * التحقق أو تغيير كلمة المرور)، وأقسامه حسب صلاحياته، والبادئة حسب السطح، وحالة القائمة الجانبية من
 * كوكي الجهاز. كل صفحة تتحقق بنفسها أيضاً (requireSection)، لأن الصفحة تُرسم مع الـlayout بالتوازي.
 * شريط «بيئة تجربة» أعلى كل صفحة في غير الإنتاج (DemoBanner يخفي نفسه في الإنتاج).
 *
 * وكلاء الأقسام يحقنون هنا: searchSources (مصادر البحث الشامل، Server Actions) وnotifications (الجرس
 * بمصدر Realtime). العقدان في src/components/admin/shell/search.ts وnotifications.ts.
 */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const [{ staff }, jar] = await Promise.all([requireStaff(), cookies()]);
  return (
    <AdminShell
      staff={{ id: staff.id, username: staff.username, display_name: staff.display_name, role: staff.role, permissions: staff.permissions }}
      sections={visibleSections(staff)}
      base={adminBase()}
      navPref={parseNavPref(jar.get(NAV_PREF_COOKIE)?.value)}
      searchSources={ADMIN_SEARCH_SOURCES}
      notifications={<LiveBell driver={dbDriver()} />}
      signOut={staffSignOut}
    >
      <DemoBanner sticky />
      {children}
    </AdminShell>
  );
}
