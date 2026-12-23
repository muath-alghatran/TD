import type { Metadata } from "next";
import { ClosingsBoard } from "@/components/admin/accounting/ClosingsBoard";
import { FilterBar } from "@/components/admin/accounting/FilterBar";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { StatCard, StatGrid } from "@/components/admin/kit/StatCard";
import { requireLeader } from "@/lib/db/session";
import { adminHref } from "@/components/admin/shell/surface";
import { loadClosings } from "@/lib/db/admin/accounting";
import { parseRangeParams } from "@/lib/validation/admin/accounting";

export const metadata: Metadata = { title: "إغلاق الكاش" };

/** إغلاقات الكاش اليومية للمشرفين: المعدود مقابل النظام والفرق ظاهر، والقائد يعتمد (برومت v3.0 §5.8). آخر 14 يوماً */
export default async function CashReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireLeader();
  const range = parseRangeParams(await searchParams, 14);
  const rows = await loadClosings(db, range.from, range.to);
  const waiting = rows.filter((r) => r.status === "submitted").length;
  const missing = rows.filter((r) => r.status === "missing").length;
  const withDiff = rows.filter((r) => r.counted !== null && r.counted !== r.system).length;
  return (
    <>
      <PageHeader title="إغلاق الكاش" description="كل مشرف يعدّ درجه آخر اليوم ويرسل المعدود، وأنت تعتمده. الفرق بين المعدود والنظام ظاهر." back={{ href: adminHref("/reports"), label: "التقارير" }} />
      <FilterBar from={range.from} to={range.to} />
      <StatGrid label="حالة الإغلاقات">
        <StatCard label="بانتظار اعتمادك" value={waiting} tone={waiting ? "live" : "default"} />
        <StatCard label="كاش بلا إغلاق" value={missing} />
        <StatCard label="إغلاقات فيها فرق" value={withDiff} />
        <StatCard label="الإغلاقات في المدى" value={rows.length} />
      </StatGrid>
      <ClosingsBoard rows={rows} />
    </>
  );
}
