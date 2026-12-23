import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { InventoryPanel } from "@/components/admin/shipping/InventoryPanel";
import { requireSection } from "@/components/admin/shell/guard";
import { loadInventory } from "@/lib/db/admin/shipping";

export const metadata: Metadata = { title: "مخزون حائل" };

/** مخزون حائل لكل قطعة وجودة (الملحق ب 8): الكمية والمحجوز والمتاح، واستلام التموين بالعدّ، والتكلفة للقائد وحده */
export default async function InventoryPage() {
  const { db, staff } = await requireSection("shipping");
  const data = await loadInventory(db);
  return (
    <>
      <PageHeader title="مخزون حائل" description="الكمية والمحجوز والمتاح، وحركات المخزون، واستلام شحنة التموين بالعدّ" />
      <InventoryPanel data={data} isLeader={staff.role === "leader"} />
    </>
  );
}
