import type { Metadata } from "next";
import Link from "next/link";
import { BarChart } from "@/components/admin/charts/BarChart";
import { DetailSection } from "@/components/admin/kit/DetailLayout";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { StatCard, StatGrid } from "@/components/admin/kit/StatCard";
import { formatDay } from "@/components/admin/kit/time";
import { ExportButton } from "@/components/admin/reports/ExportButton";
import { percentOf } from "@/components/admin/reports/model";
import { rangeFromSearch } from "@/components/admin/reports/params";
import { RangeBar } from "@/components/admin/reports/RangeBar";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { loadReviewsReport } from "@/lib/db/admin/reports";

export const metadata: Metadata = { title: "تقرير التقييمات والمطابقة" };

const rating = (v: number | null) => (v === null ? null : v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

/** التقييمات بأبعادها الثلاثة ومعها تقرير المطابقة: «القطعة طابقت سيارتك؟» نعم أو لا (الملحق ب 5.6) */
export default async function ReviewsReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireSection("reports");
  const range = await rangeFromSearch(searchParams);
  const { summary, unmatched, recentComments } = await loadReviewsReport(db, range);
  return (
    <>
      <PageHeader title="التقييمات والمطابقة" description="تقييم القطعة والتغليف والتوصيل، وهل القطعة طابقت السيارة." />
      <RangeBar path="/reports/reviews" range={range} />
      {summary.count === 0 ? (
        <EmptyState icon="messageCheck" title="ما وصلت تقييمات في هذي الفترة">
          التقييم يُطلب من العميل بعد التسليم. غيّر الفترة، أو انتظر أول تقييم.
        </EmptyState>
      ) : (
        <>
          <StatGrid label="ملخص التقييمات">
            <StatCard label="عدد التقييمات" value={summary.count} />
            <StatCard label="تقييم القطعة" value={rating(summary.part)} hint="من 5" />
            <StatCard label="التغليف" value={rating(summary.packing)} hint="من 5" />
            <StatCard label="التوصيل" value={rating(summary.delivery)} hint="من 5" />
          </StatGrid>
          <DetailSection title="توزيع تقييم القطعة" actions={<ExportButton report="reviews" range={range.key} from={range.from} to={range.to} />}>
            <BarChart label="توزيع تقييم القطعة" items={[5, 4, 3, 2, 1].map((n) => ({ key: String(n), label: `${n} نجوم`, value: summary.distribution[n - 1] }))} />
          </DetailSection>
          <DetailSection title="تقرير المطابقة">
            <StatGrid label="المطابقة">
              <StatCard label="طابقت السيارة" value={summary.matchedYes} />
              <StatCard label="ما طابقت" value={summary.matchedNo} tone={summary.matchedNo > 0 ? "live" : "default"} />
              <StatCard label="نسبة المطابقة" value={percentOf(summary.matchRate)} />
            </StatGrid>
            {unmatched.length === 0 ? (
              <p className="adm-ch-empty">ما فيه بند قالوا إنه ما طابق.</p>
            ) : (
              <table className="adm-rp-table">
                <caption>بنود ما طابقت السيارة</caption>
                <thead>
                  <tr>
                    <th scope="col">الطلب</th>
                    <th scope="col">البند</th>
                    <th scope="col">السيارة</th>
                    <th scope="col">تعليق العميل</th>
                  </tr>
                </thead>
                <tbody>
                  {unmatched.map((u) => (
                    <tr key={`${u.code}-${u.at}`}>
                      <th scope="row">
                        <Link className="adm-pr-link" href={adminHref(`/orders/${u.code}`)} dir="ltr">
                          {u.code}
                        </Link>
                      </th>
                      <td>{u.item}</td>
                      <td>{u.vehicle}</td>
                      <td>{u.comment ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </DetailSection>
          {recentComments.length > 0 ? (
            <DetailSection title="آخر التعليقات">
              <ul className="adm-rp-list" aria-label="آخر التعليقات">
                {recentComments.map((c) => (
                  <li key={`${c.code}-${c.at}`} className="adm-rp-item">
                    <span>
                      <strong dir="ltr">{c.code}</strong> · {c.rating !== null ? `${c.rating}/5` : "بلا تقييم"} · {formatDay(c.at)}
                      <br />
                      {c.comment}
                    </span>
                  </li>
                ))}
              </ul>
            </DetailSection>
          ) : null}
        </>
      )}
    </>
  );
}
