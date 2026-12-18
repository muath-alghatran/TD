import type { Metadata } from "next";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";

const SECTION = sectionByKey("prices");

export const metadata: Metadata = { title: SECTION.label };

/** الأسعار (برومت v3.0 §5.4، للقائد وحده): قطع الغيار وشغل اليد والمفاتيح والتصفية والسطحة والشحن وطلبات التسعير وExcel */
export default async function PricesPage() {
  await requireSection("prices");
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <EmptyState icon="tag" title="ما فيه أسعار محددة بعد">
        القطعة بلا سعر تظهر للعميل «السعر بعد التأكيد»، وطلبها يصير طلب تسعير يوصلك هنا. ابدأ بالسعر العام لكل قطعة وجودة، وخصّصه لجيل سيارة عند الحاجة.
      </EmptyState>
    </>
  );
}
