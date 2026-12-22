import type { Metadata } from "next";
import Link from "next/link";
import { BarChart } from "@/components/admin/charts/BarChart";
import { Meter } from "@/components/admin/charts/Meter";
import { DetailSection } from "@/components/admin/kit/DetailLayout";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { StatCard, StatGrid } from "@/components/admin/kit/StatCard";
import { ExportButton } from "@/components/admin/reports/ExportButton";
import { percentOf, VAT_THRESHOLD_HALALAS } from "@/components/admin/reports/model";
import { sarLabel } from "@/components/admin/reports/params";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { loadVatMeter } from "@/lib/db/admin/reports";

export const metadata: Metadata = { title: "حد التسجيل في ضريبة القيمة المضافة" };

const LEVEL_TEXT = { ok: "تحت حد التنبيه", alert: "وصلت 80% من الحد: راجع التسجيل", over: "تجاوزت حد التسجيل الإلزامي" } as const;

/** إيرادات آخر 12 شهراً (المدفوع ناقص المسترد) مقابل حد التسجيل الإلزامي 375,000 ر.س، وتنبيه للقائد عند 80% */
export default async function VatReportPage() {
  const { db, staff } = await requireSection("reports");
  const { meter, truncated } = await loadVatMeter(db);
  const leader = staff.role === "leader";
  const range = { from: meter.since, to: meter.since };
  return (
    <>
      <PageHeader title="حد التسجيل في ضريبة القيمة المضافة" description="الإيرادات المدفوعة في آخر 12 شهراً مقابل حد التسجيل الإلزامي (375,000 ر.س)." />
      {leader && meter.level !== "ok" ? (
        <div className="adm-rp-alert" role="alert" data-level={meter.level}>
          <strong>{meter.level === "over" ? "تجاوزت الحد." : "قربت من الحد."}</strong> إيراداتك {percentOf(meter.ratio)} من حد التسجيل الإلزامي. راجع محاسبك وإعداد{" "}
          <Link className="adm-pr-link" href={`${adminHref("/settings")}?tab=tax`}>
            التسجيل الضريبي
          </Link>
          .
        </div>
      ) : null}
      {truncated ? <p className="adm-rp-warn">الدفعات كثيرة: الرقم قد يكون أقل من الفعلي.</p> : null}
      <DetailSection title="المقياس" actions={<ExportButton report="vat" range="30d" from={range.from} to={range.to} />}>
        <StatGrid label="حد التسجيل">
          <StatCard label="إيرادات آخر 12 شهراً" value={sarLabel(meter.total)} />
          <StatCard label="حد التسجيل الإلزامي" value={sarLabel(VAT_THRESHOLD_HALALAS)} />
          <StatCard label="المتبقي للحد" value={sarLabel(meter.remaining)} />
          <StatCard label="النسبة من الحد" value={percentOf(meter.ratio)} tone={meter.level === "ok" ? "default" : "live"} />
        </StatGrid>
        <Meter label="نسبة الإيرادات من حد التسجيل" ratio={meter.ratio} level={meter.level} valueText={`${percentOf(meter.ratio)}، ${LEVEL_TEXT[meter.level]}`} />
        <p className="adm-rp-note" data-level={meter.level}>
          {LEVEL_TEXT[meter.level]}. التنبيه للقائد عند 80%.
        </p>
      </DetailSection>
      <DetailSection title="الإيراد الصافي لكل شهر">
        <BarChart label="الإيراد الصافي لكل شهر" items={meter.months.map((m) => ({ key: m.month, label: m.month, value: m.net, display: sarLabel(m.net) }))} />
        <p className="adm-rp-note">يُحسب من الدفعات المؤكدة ناقص المستردات، من {meter.since}. الحساب إرشادي، والقرار لمحاسبك.</p>
      </DetailSection>
    </>
  );
}
