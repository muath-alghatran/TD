"use client";

import { usePathname } from "next/navigation";
import { TabLinks } from "../kit/TabLinks";
import { useAdminHref } from "../shell/AdminHref";
import { stripAdminBase } from "../shell/href";

/** تبويبات قسم الشحن: الشحنات، وتحتاج تدخل، والإرجاع والتلف، والمخزون، والمدن والناقلون (للقائد) */
export const SHIPPING_TABS = [
  { key: "shipments", path: "/shipping", label: "الشحنات" },
  { key: "attention", path: "/shipping/attention", label: "تحتاج تدخل" },
  { key: "returns", path: "/shipping/returns", label: "الإرجاع والتلف" },
  { key: "inventory", path: "/shipping/inventory", label: "المخزون" },
  { key: "cities", path: "/shipping/cities", label: "المدن والناقلون" },
] as const;

export function activeShippingTab(path: string): string {
  const hit = SHIPPING_TABS.slice(1).find((t) => path === t.path || path.startsWith(`${t.path}/`));
  return hit?.key ?? "shipments";
}

export function ShippingTabs({ attention, showCities }: { attention: number | null; showCities: boolean }) {
  const href = useAdminHref();
  const current = activeShippingTab(stripAdminBase(usePathname()));
  return (
    <div className="adm-sh-tabs">
      <TabLinks
        label="أقسام الشحن"
        current={current}
        items={SHIPPING_TABS.filter((t) => showCities || t.key !== "cities").map((t) => ({
          key: t.key,
          href: href(t.path),
          label: t.label,
          count: t.key === "attention" && attention ? attention : null,
        }))}
      />
    </div>
  );
}
