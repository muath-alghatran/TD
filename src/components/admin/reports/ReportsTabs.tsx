"use client";

import { usePathname } from "next/navigation";
import { TabLinks } from "../kit/TabLinks";
import { useAdminHref } from "../shell/AdminHref";
import { stripAdminBase } from "../shell/href";

export const REPORT_TABS = [
  { key: "orders", path: "/reports", label: "الطلبات والمبيعات" },
  { key: "parts", path: "/reports/parts", label: "القطع والطلب المفقود" },
  { key: "reviews", path: "/reports/reviews", label: "التقييمات والمطابقة" },
  { key: "shipping", path: "/reports/shipping", label: "الشحن" },
  { key: "vat", path: "/reports/vat", label: "حد الضريبة" },
  { key: "payments", path: "/reports/payments", label: "المدفوعات" },
  { key: "invoices", path: "/reports/invoices", label: "الفواتير" },
  { key: "cash", path: "/reports/cash", label: "إغلاق الكاش" },
  { key: "profit", path: "/reports/profit", label: "الربح", leaderOnly: true },
] as const;

export function activeReportTab(path: string): string {
  const hit = REPORT_TABS.filter((t) => t.path !== "/reports").find((t) => path === t.path || path.startsWith(`${t.path}/`));
  return hit?.key ?? "orders";
}

/** تبويبات التقارير: تقاريري ثم روابط المحاسبة (الربح للقائد وحده) */
export function ReportsTabs({ leader }: { leader: boolean }) {
  const href = useAdminHref();
  const current = activeReportTab(stripAdminBase(usePathname()));
  return (
    <div className="adm-pr-tabs">
      <TabLinks
        label="أقسام التقارير"
        current={current}
        items={REPORT_TABS.filter((t) => !("leaderOnly" in t) || leader).map((t) => ({ key: t.key, href: href(t.path), label: t.label }))}
      />
    </div>
  );
}
