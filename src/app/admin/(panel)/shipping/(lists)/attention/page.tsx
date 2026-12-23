import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { AttentionList } from "@/components/admin/shipping/AttentionList";
import { requireSection } from "@/components/admin/shell/guard";
import { loadAttention } from "@/lib/db/admin/shipping";

export const metadata: Metadata = { title: "تحتاج تدخل" };

/** «وصلت سليمة؟» والشحنات المتعثرة: ما فتحته الشحنة على الطلب وينتظر قرارك. كرتون من اثنين لا يُغلق الطلب */
export default async function AttentionPage() {
  const { db } = await requireSection("shipping");
  const rows = await loadAttention(db);
  return (
    <>
      <PageHeader title="تحتاج تدخل" description="شحنات تعذّر تسليمها أو ضاعت أو رجعت، وطلبات وصلها ناقص أو تالف" />
      <AttentionList rows={rows} />
    </>
  );
}
