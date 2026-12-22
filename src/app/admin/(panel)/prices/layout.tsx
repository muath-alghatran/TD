import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { PricesTabs } from "@/components/admin/prices/PricesTabs";
import { requireSection } from "@/components/admin/shell/guard";
import { countOpenPriceRequests } from "@/lib/db/admin/prices";

/**
 * قسم الأسعار (برومت v3.0 §5.4، للقائد وحده بتطبيق التحقق): شريط تبويباته فوق كل صفحاته — القطع، شغل
 * اليد، المفاتيح والتصفية، السطحة، الشحن، طلبات التسعير، Excel، التكلفة والهامش، الضمان — وعدد طلبات
 * التسعير المفتوحة بجانب تبويبها. كل صفحة تتحقق بنفسها أيضاً (requireSection)، لأن الصفحة تُرسم مع
 * الـlayout بالتوازي؛ وهذا الـlayout يتحقق قبل أن يقرأ العدد.
 */
export default async function PricesLayout({ children }: { children: ReactNode }) {
  const { db } = await requireSection("prices");
  let openRequests: number | null = null;
  try {
    openRequests = await countOpenPriceRequests(db);
  } catch (error) {
    unstable_rethrow(error);
    // العدد زينة على التبويب: تعذّره لا يمنع الصفحة
  }
  return (
    <>
      <PricesTabs openRequests={openRequests} />
      {children}
    </>
  );
}
