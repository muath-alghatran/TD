import Link from "next/link";
import type { ReactNode } from "react";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";

/**
 * اللوحة التجريبية السابقة (v2.1) داخل الهيكل الجديد حتى يستبدلها وكلاء الأقسام: صفحاتها نُقلت كما هي
 * من src/app/admin إلى هنا (/admin/legacy …) بمنطقها ومكوناتها في src/components/admin/*.tsx، والروابط
 * بينها من adminHref. main للهيكل (AdminShell)، فلا main هنا، وشريط «بيئة تجربة» من (panel)/layout.tsx.
 */
const NAV_ITEMS = [
  { path: "/legacy", label: "الطلبات والأسعار" },
  { path: "/legacy/demand-gap", label: "الطلب المفقود" },
  { path: "/legacy/settings", label: "الإعدادات" },
  { path: "/legacy/orders", label: "طلبات قطع سابقة" },
];

export default async function LegacyLayout({ children }: { children: ReactNode }) {
  await requireSection("legacy");
  return (
    <div className="page adm-shell adm-legacy">
      <nav className="layers adm-nav" aria-label="أقسام اللوحة التجريبية">
        {NAV_ITEMS.map((item) => (
          <Link key={item.path} href={adminHref(item.path)} className="lay">
            {item.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
