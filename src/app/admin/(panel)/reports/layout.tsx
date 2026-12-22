import type { ReactNode } from "react";
import { ReportsTabs } from "@/components/admin/reports/ReportsTabs";
import { requireSection } from "@/components/admin/shell/guard";

/**
 * قسم التقارير (برومت v3.0 §5.10): شريط التبويبات فوق صفحاته، وفيه روابط المحاسبة (المدفوعات والفواتير
 * والكاش، والربح للقائد وحده). كل صفحة تتحقق بنفسها أيضاً، لأن الصفحة تُرسم مع الـlayout بالتوازي.
 */
export default async function ReportsLayout({ children }: { children: ReactNode }) {
  const { staff } = await requireSection("reports");
  return (
    <>
      <ReportsTabs leader={staff.role === "leader"} />
      {children}
    </>
  );
}
