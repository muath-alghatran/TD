import type { Metadata } from "next";
import { FilterBar } from "@/components/admin/accounting/FilterBar";
import { ProfitView } from "@/components/admin/accounting/ProfitView";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { adminHref } from "@/components/admin/shell/surface";
import { loadProfit } from "@/lib/db/admin/accounting";
import { requireLeader } from "@/lib/db/session";
import { parseRangeParams } from "@/lib/validation/admin/accounting";

export const metadata: Metadata = { title: "الربح التقديري" };

/** الربح التقديري: للقائد وحده (القرار 13)، من جداول التكلفة المستقلة. آخر 30 يوماً */
export default async function ProfitReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireLeader();
  const range = parseRangeParams(await searchParams, 30);
  const report = await loadProfit(db, range.from, range.to);
  return (
    <>
      <PageHeader title="الربح التقديري" description="المبيعات ناقص تكلفة الشراء والشحن المسجّلتين. تقدير للمتابعة، ما هو حساب ختامي." back={{ href: adminHref("/reports"), label: "التقارير" }} />
      <FilterBar from={range.from} to={range.to} />
      <ProfitView report={report} />
    </>
  );
}
