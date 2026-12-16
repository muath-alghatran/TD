import type { Metadata } from "next";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";

const SECTION = sectionByKey("reports");

export const metadata: Metadata = { title: SECTION.label };

/** التقارير (برومت v3.0 §5.10): بصلاحية reports، ورسوم بسيطة وتصدير CSV */
export default async function ReportsPage() {
  await requireSection("reports");
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <EmptyState icon="barChart" title="ما فيه بيانات للتقارير بعد">
        التقارير تبدأ من أول طلب: الطلبات حسب النوع والمرحلة، والمبيعات المدفوعة، والتحويل من الإرسال إلى الدفع، والالتزام بوعد 12 ساعة.
      </EmptyState>
    </>
  );
}
