import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { ShippingTabs } from "@/components/admin/shipping/ShippingTabs";
import { requireSection } from "@/components/admin/shell/guard";
import { countAttention } from "@/lib/db/admin/shipping";

/**
 * قسم الشحن (برومت v3.0 §5.5): شريط تبويباته فوق صفحاته، وعدد ما يحتاج تدخلاً بجانب تبويبه. تبويب المدن
 * والناقلين للقائد ولمن عنده صلاحية الرسوم. صفحة الشحنة وإنشاؤها خارج هذا الـlayout.
 */
export default async function ShippingListsLayout({ children }: { children: ReactNode }) {
  const { db, staff } = await requireSection("shipping");
  let attention: number | null = null;
  try {
    attention = await countAttention(db);
  } catch (error) {
    unstable_rethrow(error);
  }
  return (
    <>
      <ShippingTabs attention={attention} showCities={staff.role === "leader" || staff.permissions.includes("fees")} />
      {children}
    </>
  );
}
