import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { LaborPricingTable } from "@/components/admin/prices/LaborPricingTable";
import { requireSection } from "@/components/admin/shell/guard";
import { loadLaborPricing } from "@/lib/db/admin/prices";

export const metadata: Metadata = { title: "أسعار شغل اليد" };

/** شغل اليد (برومت v3.0 §5.4): سعر كل خدمة حجز، وتخصيص الجيل يُفتح تحت الصف */
export default async function PricesLaborPage() {
  const { db } = await requireSection("prices");
  const pricing = await loadLaborPricing(db);
  return (
    <>
      <PageHeader
        title="أسعار شغل اليد"
        description="سعر كل خدمة حجز، وتخصيص لجيل سيارة لما يختلف. الخدمة بلا سعر تظهر «السعر بعد التأكيد»."
      />
      <LaborPricingTable pricing={pricing} />
    </>
  );
}
