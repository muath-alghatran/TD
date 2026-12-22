"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { CATALOG_GROUPS, CATALOG_RESOURCES, resourceByKey } from "@/lib/validation/admin/catalog";
import { TabLinks } from "../kit/TabLinks";
import { useAdminHref } from "../shell/AdminHref";

/**
 * تبويبات الكتالوج فوق كل صفحاته: صف للمجموعات (القطع، السيارات، أطقم المفاتيح، الحجز والتشخيص، عروض
 * التصفية) وتحته صف لموارد المجموعة الحالية، ورابط «سجل التعديلات». المجموعة الحالية من أول مقطع في
 * المسار بعد /catalog، فيعمل من الـlayout بلا أن يعرف الـlayout ما تحته.
 */
export function CatalogTabs() {
  const segment = useSelectedLayoutSegment();
  const href = useAdminHref();
  const current = segment ? resourceByKey(segment) : undefined;
  const group = current?.group ?? null;
  const inGroup = group ? CATALOG_RESOURCES.filter((r) => r.group === group) : [];
  return (
    <div className="adm-cat-tabs">
      <TabLinks
        label="أقسام الكتالوج"
        current={segment === "history" ? "history" : (group ?? "overview")}
        items={[
          { key: "overview", href: href("/catalog"), label: "نظرة عامة" },
          ...CATALOG_GROUPS.map((g) => ({ key: g.key, href: href(`/catalog/${CATALOG_RESOURCES.find((r) => r.group === g.key)!.key}`), label: g.label })),
          { key: "history", href: href("/catalog/history"), label: "سجل التعديلات" },
        ]}
      />
      {inGroup.length > 1 ? (
        <TabLinks
          label={`موارد ${CATALOG_GROUPS.find((g) => g.key === group)?.label ?? ""}`}
          current={current?.key ?? ""}
          items={inGroup.map((r) => ({ key: r.key, href: href(`/catalog/${r.key}`), label: r.label }))}
        />
      ) : null}
    </div>
  );
}
