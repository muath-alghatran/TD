import type { ReactNode } from "react";
import { DemoBanner } from "@/components/shell/DemoBanner";

/**
 * إطار صفحات دخول الموظفين (/admin/login و/admin/password و/admin/mfa): عمود الدخول نفسه بنظام
 * التصميم الحالي (.card و.btn وأصناف login-*)، بلا غلاف اللوحة. الصفحة ترسم main واحداً بنفسها، فغلاف
 * اللوحة (وكيل اللوحة) لا يلف هذه الصفحات بـ main ثانٍ.
 */
export function StaffAuthFrame({ children, foot }: { children: ReactNode; foot?: ReactNode }) {
  return (
    <main id="main" className="screen staff-auth">
      <div className="page login-col">
        <DemoBanner bare />
        <div className="login-panel">{children}</div>
        {foot ? <div className="login-foot">{foot}</div> : null}
      </div>
    </main>
  );
}
