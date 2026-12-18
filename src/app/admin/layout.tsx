import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./admin.css";

/**
 * جذر لوحة التحكم: ملف أنماطها وحده (admin.css، القرار 306: لا يصل لصفحات العميل)، ولا فهرسة، وغلاف
 * بلا main. الهيكل (القائمة والشريط العلوي والبحث والجرس) في (panel)/layout.tsx خلف دخول الموظف، وصفحات
 * الدخول (login وpassword وmfa) خارجه وترسم main بنفسها.
 */
export const metadata: Metadata = {
  title: { default: "لوحة التحكم", template: "%s — لوحة التحكم" },
  description: "لوحة تحكم ترست درايف للموظفين.",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="adm-root">{children}</div>;
}
