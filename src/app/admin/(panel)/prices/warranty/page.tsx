import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { WarrantyTable } from "@/components/admin/prices/WarrantyTable";
import { requireSection } from "@/components/admin/shell/guard";
import { loadWarrantyTable } from "@/lib/db/admin/prices";

export const metadata: Metadata = { title: "الضمان" };

/** الضمان (برومت v3.0 §5.4، للقائد وحده): مدة كل فئة قطع لكل جودة */
export default async function PricesWarrantyPage() {
  const { db } = await requireSection("prices");
  const table = await loadWarrantyTable(db);
  return (
    <>
      <PageHeader title="الضمان" description="مدة ضمان كل فئة قطع لكل جودة. الضمان يشمل التركيب عندنا. المدة الفارغة تظهر للعميل «تتحدد مع تأكيد السعر»." />
      <WarrantyTable table={table} />
    </>
  );
}
