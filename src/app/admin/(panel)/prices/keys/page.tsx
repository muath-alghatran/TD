import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { KeysTasfiyaTables } from "@/components/admin/prices/KeysTasfiyaTables";
import { requireSection } from "@/components/admin/shell/guard";
import { loadKeysTasfiyaPricing } from "@/lib/db/admin/prices";

export const metadata: Metadata = { title: "أسعار المفاتيح والتصفية" };

/** المفاتيح والتصفية (برومت v3.0 §5.4): سعر كل طقم مفاتيح، وسعر كل عرض تصفية لكل جودة */
export default async function PricesKeysPage() {
  const { db } = await requireSection("prices");
  const pricing = await loadKeysTasfiyaPricing(db);
  return (
    <>
      <PageHeader title="المفاتيح والتصفية" description="الطقم مفتاحان مع البرمجة في المركز. والتصفية قطع جديدة وشغل يد لموديل محدد. بلا سعر يظهر «السعر بعد التأكيد»." />
      <KeysTasfiyaTables pricing={pricing} />
    </>
  );
}
