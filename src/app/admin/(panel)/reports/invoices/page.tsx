import type { Metadata } from "next";
import { FilterBar } from "@/components/admin/accounting/FilterBar";
import { InvoicesLedger } from "@/components/admin/accounting/InvoicesLedger";
import { sar } from "@/components/admin/accounting/model";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { StatCard, StatGrid } from "@/components/admin/kit/StatCard";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { loadInvoices } from "@/lib/db/admin/accounting";
import { parseRangeParams } from "@/lib/validation/admin/accounting";

export const metadata: Metadata = { title: "الفواتير" };

/** قائمة الفواتير والإشعارات الدائنة بالترقيم المتسلسل (برومت v3.0 §5.8): آخر 30 يوماً، والمدى من الفلاتر */
export default async function InvoicesReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireSection("reports");
  const range = parseRangeParams(await searchParams, 30);
  const { rows, truncated } = await loadInvoices(db, range.from, range.to);
  const invoices = rows.filter((r) => r.kind === "invoice");
  const notes = rows.filter((r) => r.kind === "credit_note");
  const vat = rows.reduce((n, r) => n + (r.kind === "invoice" ? r.vat_amount : -r.vat_amount), 0);
  return (
    <>
      <PageHeader
        title="الفواتير"
        description="الترقيم متسلسل بلا فجوات، والإلغاء بإشعار دائن لا بالحذف. النوع كما صدرت الفاتورة."
        back={{ href: adminHref("/reports"), label: "التقارير" }}
      />
      <FilterBar from={range.from} to={range.to} />
      <StatGrid label="مجاميع المدى">
        <StatCard label="فواتير" value={invoices.length} hint={sar(invoices.reduce((n, r) => n + r.total, 0))} />
        <StatCard label="إشعارات دائنة" value={notes.length} hint={sar(notes.reduce((n, r) => n + r.total, 0))} />
        <StatCard label="فواتير ملغاة" value={invoices.filter((r) => r.credited).length} />
        <StatCard label="ضريبة المدى (صافي)" value={sar(vat)} hint="من الفواتير الضريبية المبسطة فقط" />
      </StatGrid>
      <InvoicesLedger rows={rows} truncated={truncated} />
    </>
  );
}
