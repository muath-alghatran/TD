import type { Metadata } from "next";
import Link from "next/link";
import { DetailSection } from "@/components/admin/kit/DetailLayout";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { StatCard, StatGrid } from "@/components/admin/kit/StatCard";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { ExportButton } from "@/components/admin/reports/ExportButton";
import { rangeFromSearch } from "@/components/admin/reports/params";
import { RangeBar } from "@/components/admin/reports/RangeBar";
import { formatDay } from "@/components/admin/kit/time";
import { loadDemandReport, loadUnpriced } from "@/lib/db/admin/reports";

export const metadata: Metadata = { title: "تقرير القطع والطلب المفقود" };

/**
 * القطع بلا سعر (كل قطعة منشورة × جودة بلا سعر عام)، والطلب المفقود (demand_gap مجمّعاً: برقم القطعة
 * أو اسمها أو نص البحث، بعدد المرات والمدن). الأول لا يتأثر بالفترة، والثاني بها.
 */
export default async function PartsReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db, staff } = await requireSection("reports");
  const range = await rangeFromSearch(searchParams);
  const [unpriced, demand] = await Promise.all([loadUnpriced(db), loadDemandReport(db, range)]);
  const leader = staff.role === "leader";
  return (
    <>
      <PageHeader title="القطع بلا سعر والطلب المفقود" description="ما ينقصه سعر في الكتالوج المنشور، وما بحث عنه العملاء ولقوه ناقصاً." />
      <RangeBar path="/reports/parts" range={range} />

      <DetailSection title="القطع بلا سعر" actions={<ExportButton report="unpriced" range={range.key} from={range.from} to={range.to} />}>
        {unpriced.total === 0 ? (
          <EmptyState compact icon="tag" title="كل القطع المنشورة لها سعر" heading={3}>
            ما فيه قطعة منشورة بلا سعر. أي قطعة تنشرها جديدة تظهر هنا حتى تسعّرها.
          </EmptyState>
        ) : (
          <>
            <StatGrid label="ملخص القطع بلا سعر">
              <StatCard label="قطع بلا سعر" value={unpriced.total} hint="عند العميل: السعر بعد التأكيد" />
              <StatCard label="أنظمة فيها نقص" value={unpriced.groups.length} />
            </StatGrid>
            {unpriced.groups.map((g) => (
              <div key={g.system} className="adm-rp-group">
                <h3 className="adm-rp-sub">
                  {g.systemName} <span className="muted">({g.parts.length})</span>
                </h3>
                <ul className="adm-rp-list" aria-label={`قطع ${g.systemName} بلا سعر`}>
                  {g.parts.map((p) => (
                    <li key={p.part_key} className="adm-rp-item">
                      <span>
                        <strong>{p.name}</strong>
                        <span className="hint"> · بلا سعر: {p.grades.join("، ")}</span>
                      </span>
                      {leader ? (
                        <Link className="adm-pr-link" href={adminHref(`/prices/parts/${p.part_key}`)}>
                          سعّرها
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {!leader ? <p className="hint">التسعير للقائد وحده. نبّهه بقائمة القطع.</p> : null}
          </>
        )}
      </DetailSection>

      <DetailSection title="الطلب المفقود" actions={<ExportButton report="demand" range={range.key} from={range.from} to={range.to} />}>
        <p className="adm-rp-note">مرتب بالتكرار. منه نعرف أي قطع نضيفها أو نوفّرها، وأي سيارات ناقصة من القائمة.</p>
        {demand.truncated ? <p className="adm-rp-warn">الفترة كبيرة: عرضنا أول 20,000 سجل. ضيّق الفترة.</p> : null}
        {demand.groups.length === 0 ? (
          <EmptyState compact icon="search" title="ما فيه طلب مفقود في هذي الفترة" heading={3}>
            كل بحث العملاء وجد نتيجة، أو ما بحث أحد. جرّب فترة أطول.
          </EmptyState>
        ) : (
          <table className="adm-rp-table">
            <caption className="visually-hidden">الطلب المفقود مرتباً بالتكرار</caption>
            <thead>
              <tr>
                <th scope="col">الطلب</th>
                <th scope="col">المرات</th>
                <th scope="col">المدن</th>
                <th scope="col">السبب</th>
                <th scope="col">آخر مرة</th>
              </tr>
            </thead>
            <tbody>
              {demand.groups.slice(0, 100).map((g) => (
                <tr key={g.key}>
                  <th scope="row">
                    {g.title}
                    {g.isVehicle ? <span className="hint"> · سيارة غير موجودة</span> : null}
                    {g.oem ? (
                      <span className="hint" dir="ltr">
                        {" "}
                        · {g.oem}
                      </span>
                    ) : null}
                  </th>
                  <td>{g.count}</td>
                  <td>{g.cities.length > 0 ? g.cities.join("، ") : "—"}</td>
                  <td>{g.reasons.join("، ")}</td>
                  <td>{formatDay(g.latest)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </DetailSection>
    </>
  );
}
