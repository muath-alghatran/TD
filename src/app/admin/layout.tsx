import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import type { ReactNode } from "react";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { TopBar } from "@/components/shell/TopBar";
import "./admin.css";

/** لوحة التحكم التجريبية — غير مربوطة في قوائم الموقع، ولا تُفهرس */
export const metadata: Metadata = {
  ...pageMetadata({ title: "لوحة التحكم", description: "لوحة التحكم التجريبية لطلبات ترست درايف.", noindex: true }),
  robots: { index: false, follow: false, nocache: true },
};

const NAV_ITEMS = [
  { href: "/admin", label: "الطلبات والأسعار" },
  { href: "/admin/demand-gap", label: "الطلب المفقود" },
  { href: "/admin/settings", label: "الإعدادات" },
  { href: "/admin/orders", label: "طلبات قطع سابقة" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <TopBar />
      <DemoBanner sticky />
      <div className="page adm-shell">
        <nav className="layers adm-nav" aria-label="أقسام لوحة التحكم">
          {NAV_ITEMS.map((item) => (
            <Link key={item.href} href={item.href} className="lay">
              {item.label}
            </Link>
          ))}
        </nav>
        <main id="main">{children}</main>
      </div>
    </>
  );
}
