import type { Metadata } from "next";
import Link from "next/link";
import { adminHref } from "@/components/admin/shell/surface";
import { Icon } from "@/components/ui/Icon";

/** «الصفحة غير موجودة — لوحة التحكم» (قالب العنوان في admin/layout.tsx) */
export const metadata: Metadata = {
  title: "الصفحة غير موجودة",
  robots: { index: false, follow: false },
};

/**
 * 404 اللوحة خارج هيكلها: لمسار تحت /admin بلا صفحة (src/app/admin/[...rest])، ولصفحات العميل على سطح
 * اللوحة. بلا شريط الموقع ولا روابطه، وزر واحد يرجع للوحة (ومن لم يدخل يمر على صفحة الدخول).
 * والقسم الذي ليس ضمن صلاحيات الموظف له صفحته داخل الهيكل: (panel)/not-found.tsx.
 */
export default function AdminNotFound() {
  return (
    <main id="main" className="stage">
      <div className="card empty not-found">
        <span className="tile-ic">
          <Icon name="search" size={22} strokeWidth={1.75} />
        </span>
        <p className="not-found-code">404</p>
        <h1 className="not-found-title">هذه الصفحة غير موجودة</h1>
        <p>الرابط غير صحيح.</p>
        <Link className="btn btn-primary btn-lg" href={adminHref("/")}>
          ارجع للوحة التحكم
          <Icon name="chevronLeft" size={18} strokeWidth={2} />
        </Link>
      </div>
    </main>
  );
}
