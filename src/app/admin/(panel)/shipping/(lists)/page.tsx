import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { ShipmentsBoard } from "@/components/admin/shipping/ShipmentsBoard";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { loadShipmentList } from "@/lib/db/admin/shipping";

const SECTION = sectionByKey("shipping");

export const metadata: Metadata = { title: SECTION.label };

/** الشحن (برومت v3.0 §5.5): الشحنات بحالاتها، وطابور «راجع التتبع اليوم»، والراكدة ونقل المدن المتأخر */
export default async function ShippingPage() {
  const { db } = await requireSection("shipping");
  const { rows } = await loadShipmentList(db);
  return (
    <>
      <PageHeader title={SECTION.label} description="الشحنات وأرقام التتبع، وما يحتاج مراجعة اليوم" />
      <ShipmentsBoard rows={rows} nowIso={new Date().toISOString()} />
    </>
  );
}
