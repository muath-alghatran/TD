"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { TabLinks } from "../kit/TabLinks";
import { useAdminHref } from "../shell/AdminHref";
import { stripAdminBase } from "../shell/href";
import { PRICES_TABS, activePricesTab } from "./tabs";

/**
 * تبويبات قسم الأسعار (روابط بين صفحاته): يرسمها prices/layout.tsx مرة فوق كل صفحات القسم، ومنها صفحتا
 * الشحن وExcel. التبويب الحالي من عنوان المتصفح بعد حذف بادئة السطح، وعدد طلبات التسعير المفتوحة بجانب
 * تبويبها. الشريط يتمرر أفقياً على الشاشات الضيقة، والتبويب الحالي يُحضَر للظاهر.
 */
export function PricesTabs({ openRequests }: { openRequests: number | null }) {
  const href = useAdminHref();
  const pathname = usePathname();
  const current = activePricesTab(stripAdminBase(pathname));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const strip = ref.current?.querySelector<HTMLElement>(".adm-tablinks");
    const active = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !active) return;
    // تمرير الشريط نفسه فقط (لا scrollIntoView: يحرّك الصفحة عمودياً)
    const a = active.getBoundingClientRect();
    const s = strip.getBoundingClientRect();
    if (a.left < s.left) strip.scrollBy({ left: a.left - s.left - 12 });
    else if (a.right > s.right) strip.scrollBy({ left: a.right - s.right + 12 });
  }, [current]);

  return (
    <div ref={ref} className="adm-pr-tabs">
      <TabLinks
        label="أقسام الأسعار"
        current={current}
        items={PRICES_TABS.map((tab) => ({
          key: tab.key,
          href: href(tab.path),
          label: tab.label,
          count: tab.key === "requests" && openRequests ? openRequests : null,
        }))}
      />
    </div>
  );
}
