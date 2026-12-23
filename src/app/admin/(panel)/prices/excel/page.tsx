import type { Metadata } from "next";
import { ExcelImport } from "@/components/admin/excel/ExcelImport";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";

export const metadata: Metadata = { title: "أسعار Excel" };

/**
 * Excel (برومت v3.0 §5.4، القرار 311): تصدير الأسعار ملفاً، ثم استيراده بمعاينة الفروقات والتحقق قبل
 * الاعتماد، ويُطبَّق دفعة واحدة في السجل. للقائد وحده (requireSection + الـlayout + القاعدة).
 */
export default async function PricesExcelPage() {
  await requireSection("prices");
  return (
    <>
      <PageHeader title="أسعار Excel" description="نزّل الأسعار في ملف، عدّلها، وارفعه. تشوف الفروقات قبل ما تعتمد." />
      <ExcelImport />
    </>
  );
}
