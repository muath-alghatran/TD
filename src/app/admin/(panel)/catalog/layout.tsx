import type { ReactNode } from "react";
import { CatalogTabs } from "@/components/admin/catalog/CatalogTabs";
import { requireSection } from "@/components/admin/shell/guard";

/**
 * قسم الكتالوج (برومت v3.0 §5.6، بصلاحية edit_catalog بلا أسعار): تبويباته فوق كل صفحاته. كل صفحة تتحقق
 * بنفسها أيضاً (requireSection) لأنها تُرسم مع الـlayout بالتوازي.
 */
export default async function CatalogLayout({ children }: { children: ReactNode }) {
  await requireSection("catalog");
  return (
    <>
      <CatalogTabs />
      {children}
    </>
  );
}
