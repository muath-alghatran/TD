import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { ReturnsPanel } from "@/components/admin/shipping/ReturnsPanel";
import { requireSection } from "@/components/admin/shell/guard";
import { loadReturns } from "@/lib/db/admin/shipping";

export const metadata: Metadata = { title: "الإرجاع والتلف" };

/** طلبات الإرجاع (عدول، خطأ منا، تلف نقل، ضمان): الفحص عند الوصول ومصير القطعة ومطالبة الناقل */
export default async function ReturnsPage() {
  const { db } = await requireSection("shipping");
  const rows = await loadReturns(db);
  return (
    <>
      <PageHeader title="الإرجاع والتلف" description="الفحص عند الوصول، ومن يتحمل الشحن، ومصير القطعة، ومطالبة الناقل" />
      <ReturnsPanel rows={rows} nowIso={new Date().toISOString()} />
    </>
  );
}
