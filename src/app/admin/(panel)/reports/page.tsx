import type { Metadata } from "next";
import Link from "next/link";
import { BarChart } from "@/components/admin/charts/BarChart";
import { DayChart } from "@/components/admin/charts/DayChart";
import { Funnel } from "@/components/admin/charts/Funnel";
import { DetailSection } from "@/components/admin/kit/DetailLayout";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { StatCard, StatGrid } from "@/components/admin/kit/StatCard";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { adminHref } from "@/components/admin/shell/surface";
import { ExportButton } from "@/components/admin/reports/ExportButton";
import { percentOf } from "@/components/admin/reports/model";
import { rangeFromSearch, sarLabel, sarShort } from "@/components/admin/reports/params";
import { RangeBar } from "@/components/admin/reports/RangeBar";
import { loadOrdersReport } from "@/lib/db/admin/reports";

const SECTION = sectionByKey("reports");

export const metadata: Metadata = { title: SECTION.label };

/**
 * التقارير: الطلبات حسب النوع والمرحلة والفترة، والمبيعات المدفوعة، والتحويل (أُرسل ثم اعتُمد ثم دُفع)،
 * والالتزام بوعد الرد (برومت v3.0 §5.10). كلها تُحسب وقت القراءة من الطلبات والدفعات بجلسة الموظف.
 */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireSection("reports");
  const range = await rangeFromSearch(searchParams);
  const data = await loadOrdersReport(db, range);
  const { orders, sales, commitment } = data;
  const paidCount = data.funnel[2]?.count ?? 0;

  return (
    <>
      <PageHeader title={SECTION.label} description="الطلبات والمبيعات والتحويل والالتزام بوعد الرد، لفترة تختارها. التنزيل CSV بجانب كل تقرير." />
      <RangeBar path="/reports" range={range} />
      {data.truncated ? (
        <p className="adm-rp-warn" role="status">
          الفترة كبيرة: عرضنا أول 20,000 صف فقط. ضيّق الفترة لأرقام كاملة.
        </p>
      ) : null}

      {orders.total === 0 && sales.payments === 0 ? (
        <EmptyState icon="barChart" title="ما فيه طلبات في هذي الفترة">
          غيّر الفترة من الأعلى، أو انتظر أول طلب. التقارير تتحدث مع كل طلب جديد.
        </EmptyState>
      ) : (
        <>
          <StatGrid label="ملخص الفترة">
            <StatCard label="طلبات الفترة" value={orders.total} hint={`${orders.cancelled} ملغي`} />
            <StatCard label="طلبات مدفوعة" value={paidCount} />
            <StatCard label="المبيعات المدفوعة (صافي)" value={sarLabel(sales.net)} hint={sales.refunds > 0 ? `بعد استرداد ${sarLabel(sales.refunds)}` : undefined} />
            <StatCard label="الالتزام بوعد الرد" value={percentOf(commitment.rate)} hint={`${commitment.late + commitment.openOverdue} تجاوز الوعد`} tone={commitment.openOverdue > 0 ? "live" : "default"} />
          </StatGrid>

          <DetailSection title="الطلبات" actions={<ExportButton report="orders" range={range.key} from={range.from} to={range.to} />}>
            <div className="adm-rp-grid">
              <div>
                <h3 className="adm-rp-sub">الطلبات المرسلة كل يوم</h3>
                <DayChart label="الطلبات المرسلة كل يوم" points={orders.perDay} format={(v) => String(Math.round(v))} unit="طلب" />
              </div>
              <div>
                <h3 className="adm-rp-sub">حسب النوع</h3>
                <BarChart label="الطلبات حسب النوع" items={orders.byKind.map((b) => ({ key: b.key, label: b.label, value: b.count }))} />
                <h3 className="adm-rp-sub">حسب المرحلة</h3>
                <BarChart label="الطلبات حسب المرحلة" items={orders.byStage.map((b) => ({ key: b.key, label: b.label, value: b.count, tone: b.key === "cancelled" ? "muted" : "live" }))} />
              </div>
            </div>
          </DetailSection>

          <DetailSection title="المبيعات المدفوعة" actions={<ExportButton report="sales" range={range.key} from={range.from} to={range.to} />}>
            <p className="adm-rp-note">
              الدفعات المؤكدة ناقص المستردات داخل الفترة: {sarLabel(sales.gross)} دُفع، و{sarLabel(sales.refunds)} استُرد، والصافي {sarLabel(sales.net)}.
            </p>
            <div className="adm-rp-grid">
              <div>
                <h3 className="adm-rp-sub">الصافي كل يوم</h3>
                <DayChart label="صافي المبيعات كل يوم" points={sales.perDay} format={sarShort} unit="ر.س" />
              </div>
              <div>
                <h3 className="adm-rp-sub">حسب طريقة الدفع</h3>
                <BarChart label="المبيعات حسب طريقة الدفع" items={sales.byMethod.map((b) => ({ key: b.key, label: b.label, value: b.net, display: sarLabel(b.net) }))} />
                <h3 className="adm-rp-sub">حسب نوع الطلب</h3>
                <BarChart label="المبيعات حسب نوع الطلب" items={sales.byKind.map((b) => ({ key: b.key, label: b.label, value: b.net, display: sarLabel(b.net) }))} />
              </div>
            </div>
          </DetailSection>

          <DetailSection title="التحويل: أُرسل ثم اعتُمد ثم دُفع">
            <Funnel steps={data.funnel} />
          </DetailSection>

          <DetailSection title="الالتزام بوعد الرد" actions={<ExportButton report="commitment" range={range.key} from={range.from} to={range.to} />}>
            <p className="adm-rp-note">
              الوعد المكتوب للعميل: نرد خلال مهلة الرد بحساب الدوام. الرد = اعتماد الطلب أو إلغاؤه. الطلب المنتظر بيانات العميل لا يُحسب عليه التأخير.
            </p>
            <StatGrid label="الالتزام بالوعد">
              <StatCard label="رُدّ عليه في الوقت" value={commitment.met} />
              <StatCard label="رُدّ عليه متأخراً" value={commitment.late} />
              <StatCard label="مفتوح وتجاوز الوعد" value={commitment.openOverdue} tone={commitment.openOverdue > 0 ? "live" : "default"} />
              <StatCard label="مفتوح داخل الوعد" value={commitment.open} />
            </StatGrid>
            {commitment.worst.length > 0 ? (
              <table className="adm-rp-table">
                <caption>أكثر الطلبات تأخراً</caption>
                <thead>
                  <tr>
                    <th scope="col">الطلب</th>
                    <th scope="col">التأخر</th>
                    <th scope="col">الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {commitment.worst.map((w) => (
                    <tr key={w.code}>
                      <th scope="row">
                        <Link className="adm-pr-link" href={adminHref(`/orders/${w.code}`)} dir="ltr">
                          {w.code}
                        </Link>
                      </th>
                      <td>{w.hours} ساعة</td>
                      <td>{w.open ? "ما زال مفتوحاً" : "رُدّ عليه"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="adm-ch-empty">ما فيه طلب تجاوز الوعد في هذي الفترة.</p>
            )}
          </DetailSection>
        </>
      )}
    </>
  );
}
