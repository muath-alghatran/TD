import Link from "next/link";
import type { ReactNode } from "react";

/**
 * تبويبات بين صفحات القسم (روابط): شرائح .lay من نظام التصميم، والحالي aria-current="page". تعمل في
 * الخادم: الصفحة تعرف مفتاحها فتمرره في current. الروابط جاهزة (adminHref أو useAdminHref).
 *
 *   <TabLinks label="أقسام الأسعار" current="parts" items={[{ key: "parts", href: adminHref("/prices"), label: "قطع الغيار" }, …]} />
 */
export function TabLinks({
  label,
  items,
  current,
}: {
  label: string;
  items: readonly { key: string; href: string; label: ReactNode; count?: number | null }[];
  current: string;
}) {
  return (
    <nav aria-label={label} className="layers adm-tablinks">
      {items.map((item) => (
        <Link key={item.key} href={item.href} className="lay" aria-current={item.key === current ? "page" : undefined}>
          {item.label}
          {item.count != null ? <span className="adm-count">{item.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
