import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { PartsPricingTable } from "@/components/admin/prices/PartsPricingTable";
import { requireSection } from "@/components/admin/shell/guard";
import { loadPartsPricing } from "@/lib/db/admin/prices";

export const metadata: Metadata = { title: "أسعار القطع" };

/** أسعار القطع (برومت v3.0 §5.4، للقائد وحده): كل قطعة × جودة بالسعر العام والضمان والتوفر، وتعديل بتأكيد */
export default async function PricesPartsPage() {
  const { db } = await requireSection("prices");
  const pricing = await loadPartsPricing(db);
  return (
    <>
      <PageHeader
        title="أسعار القطع"
        description="السعر العام لكل قطعة وجودة، ويظهر للعميل خلال ثوانٍ من حفظه. القطعة بلا سعر تظهر «السعر بعد التأكيد» وطلبها يصير طلب تسعير. افتح القطعة لتخصيص سعر جيل سيارة وشوف سجل تغييراتها. الطلب المعتمد يبقى بسعره المثبّت."
      />
      <PartsPricingTable pricing={pricing} />
    </>
  );
}
