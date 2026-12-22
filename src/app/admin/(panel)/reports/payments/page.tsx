import type { Metadata } from "next";
import { Field } from "@/components/admin/kit/Field";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { StatCard, StatGrid } from "@/components/admin/kit/StatCard";
import { FilterBar } from "@/components/admin/accounting/FilterBar";
import { PaymentsLedger } from "@/components/admin/accounting/PaymentsLedger";
import { METHOD_LABEL, paymentTotals, sar } from "@/components/admin/accounting/model";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { loadPayments, loadStaffOptions } from "@/lib/db/admin/accounting";
import { parsePaymentsFilters } from "@/lib/validation/admin/accounting";

export const metadata: Metadata = { title: "سجل المدفوعات" };

/** سجل المدفوعات والمستردات (برومت v3.0 §5.8) بفلاتر اليوم والطريقة والموظف، وتصدير CSV، ومطابقة القائد لمراجع الرابط اليدوي */
export default async function PaymentsReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db, staff } = await requireSection("reports");
  const filters = parsePaymentsFilters(await searchParams);
  const [{ rows, truncated }, staffOptions] = await Promise.all([loadPayments(db, filters), loadStaffOptions(db)]);
  const totals = paymentTotals(rows);
  const isLeader = staff.role === "leader";
  return (
    <>
      <PageHeader
        title="سجل المدفوعات"
        description="كل دفعة واسترداد بطريقتها ومرجعها ومن سجّلها. المدى بتوقيت الرياض."
        back={{ href: adminHref("/reports"), label: "التقارير" }}
      />
      <FilterBar from={filters.from} to={filters.to}>
        <Field label="الطريقة">
          {(p) => (
            <select {...p} name="method" className="input" defaultValue={filters.method ?? ""}>
              <option value="">كل الطرق</option>
              {Object.entries(METHOD_LABEL).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="النوع">
          {(p) => (
            <select {...p} name="kind" className="input" defaultValue={filters.kind ?? ""}>
              <option value="">دفعات ومستردات</option>
              <option value="payment">الدفعات فقط</option>
              <option value="refund">المستردات فقط</option>
            </select>
          )}
        </Field>
        <Field label="الموظف">
          {(p) => (
            <select {...p} name="staff" className="input" defaultValue={filters.staff ?? ""}>
              <option value="">كل الموظفين</option>
              {staffOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <label className="acc-check">
          <input type="checkbox" name="unreconciled" value="1" defaultChecked={filters.unreconciled} />
          <span>مراجع الرابط اليدوي غير المطابقة فقط</span>
        </label>
      </FilterBar>

      <StatGrid label="مجاميع المدى">
        <StatCard label="الصافي" value={sar(totals.net)} tone="live" hint={`دفعات ${sar(totals.payments)} ومستردات ${sar(totals.refunds)}`} />
        <StatCard label="كاش" value={sar(totals.by_method.cash)} />
        <StatCard label="رابط يدوي" value={sar(totals.by_method.manual_link)} />
        <StatCard label="بانتظار المطابقة" value={totals.unreconciled_count} hint={totals.unreconciled_count ? sar(totals.unreconciled_total) : "كلها مطابقة"} />
      </StatGrid>

      <PaymentsLedger rows={rows} filters={filters} isLeader={isLeader} canExport truncated={truncated} />
    </>
  );
}
