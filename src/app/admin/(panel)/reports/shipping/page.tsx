import type { Metadata } from "next";
import { BarChart } from "@/components/admin/charts/BarChart";
import { DetailSection } from "@/components/admin/kit/DetailLayout";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { StatCard, StatGrid } from "@/components/admin/kit/StatCard";
import { ExportButton } from "@/components/admin/reports/ExportButton";
import { percentOf } from "@/components/admin/reports/model";
import { rangeFromSearch, sarLabel } from "@/components/admin/reports/params";
import { RangeBar } from "@/components/admin/reports/RangeBar";
import { requireSection } from "@/components/admin/shell/guard";
import { loadShippingReport } from "@/lib/db/admin/reports";

export const metadata: Metadata = { title: "تقارير الشحن" };

const rating = (v: number | null) => (v === null ? null : v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

/**
 * تقارير الشحن (البند 6.7 بنسخة الافتتاح): الشحنات حسب المدينة والناقل والمسار والمصدر، وأيام التسليم الفعلية،
 * والوعد مقابل الفعلي، والتلف والمرتجع وتعذر التسليم، والرسوم المحصّلة مقابل التكلفة (للقائد وحده)،
 * والتقييم بأبعاده الثلاثة، ومؤشرات الملحق ب: من الدفع لاستلام الناقل لكل مصدر، والتحويل حسب طريقة الاستلام.
 */
export default async function ShippingReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db, staff } = await requireSection("reports");
  const range = await rangeFromSearch(searchParams);
  const data = await loadShippingReport(db, range, { leader: staff.role === "leader" });
  const s = data.summary;
  const rv = data.reviews;
  return (
    <>
      <PageHeader title="تقارير الشحن" description="الشحنات والتسليم والوعد والتلف والرسوم، لفترة تختارها." actions={<ExportButton report="shipping" range={range.key} from={range.from} to={range.to} />} />
      <RangeBar path="/reports/shipping" range={range} />
      {data.truncated ? <p className="adm-rp-warn">الفترة كبيرة: عرضنا أول 20,000 صف. ضيّق الفترة.</p> : null}
      {s.shipments === 0 && s.conversion.length === 0 ? (
        <EmptyState icon="truck" title="ما فيه شحنات في هذي الفترة">
          أي طلب توصيل يُدفع ويُشحن يظهر هنا. غيّر الفترة من الأعلى.
        </EmptyState>
      ) : (
        <>
          <StatGrid label="ملخص الشحن">
            <StatCard label="شحنات العملاء" value={s.shipments} />
            <StatCard label="سُلّمت" value={s.rates.delivered} />
            <StatCard label="الالتزام بالوعد" value={percentOf(s.promise.rate)} hint={s.promise.measured > 0 ? `${s.promise.kept} من ${s.promise.measured}` : "ما فيه قياس بعد"} />
            <StatCard label="ألغي بعد الدفع" value={s.cancelledAfterPayment} />
          </StatGrid>

          <DetailSection title="الشحنات حسب المدينة والناقل والمسار والمصدر">
            <div className="adm-rp-grid">
              <div>
                <h3 className="adm-rp-sub">المدينة</h3>
                <BarChart label="الشحنات حسب المدينة" items={s.byCity.slice(0, 12).map((b) => ({ key: b.key, label: b.label, value: b.count }))} />
                <h3 className="adm-rp-sub">الناقل</h3>
                <BarChart label="الشحنات حسب الناقل" items={s.byCarrier.map((b) => ({ key: b.key, label: b.label, value: b.count }))} />
              </div>
              <div>
                <h3 className="adm-rp-sub">المسار</h3>
                <BarChart label="الشحنات حسب المسار" items={s.byLane.map((b) => ({ key: b.key, label: b.label, value: b.count }))} />
                <h3 className="adm-rp-sub">المصدر</h3>
                <BarChart label="الشحنات حسب المصدر" items={s.byOrigin.map((b) => ({ key: b.key, label: b.label, value: b.count }))} />
              </div>
            </div>
          </DetailSection>

          <DetailSection title="أيام التسليم الفعلية">
            <p className="adm-rp-note">من استلام الناقل إلى التسليم، لكل ناقل ومدينة. منها نحدّث أيام شحن المدينة ومعامل ثقتها.</p>
            {s.delivery.length === 0 ? (
              <p className="adm-ch-empty">ما سُلّمت شحنة في هذي الفترة.</p>
            ) : (
              <table className="adm-rp-table">
                <caption className="visually-hidden">أيام التسليم لكل ناقل ومدينة</caption>
                <thead>
                  <tr>
                    <th scope="col">الناقل</th>
                    <th scope="col">المدينة</th>
                    <th scope="col">الشحنات</th>
                    <th scope="col">المتوسط (أيام)</th>
                    <th scope="col">أقل</th>
                    <th scope="col">أكثر</th>
                  </tr>
                </thead>
                <tbody>
                  {s.delivery.map((d) => (
                    <tr key={`${d.carrier}|${d.city}`}>
                      <th scope="row">{d.carrier}</th>
                      <td>{d.city}</td>
                      <td>{d.count}</td>
                      <td>{d.avgDays}</td>
                      <td>{d.minDays}</td>
                      <td>{d.maxDays}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </DetailSection>

          <DetailSection title="الالتزام بالوعد">
            <StatGrid label="الوعد مقابل الفعلي">
              <StatCard label="وعد محقق" value={s.promise.kept} />
              <StatCard label="وعد منكسر" value={s.promise.broken} tone={s.promise.broken > 0 ? "live" : "default"} />
              <StatCard label="متوسط الوعد (أيام عمل)" value={s.promise.avgPromise} />
              <StatCard label="متوسط الفعلي (أيام عمل)" value={s.promise.avgActual} />
            </StatGrid>
            {s.lateCreditTotal !== null ? <p className="adm-rp-note">تعويض التأخير المفعّل: {sarLabel(s.lateCreditTotal)} على الوعود المنكسرة (لا يشمل ما سببه العميل).</p> : <p className="adm-rp-note">تعويض التأخير مطفأ.</p>}
            <p className="adm-rp-note">كسر الوعد حسب سببه (تجهيز، ناقل، عميل) يحتاج تسجيل السبب عند التأخير، وما هو مسجَّل بعد.</p>
          </DetailSection>

          <DetailSection title="التلف والمرتجع وتعذّر التسليم">
            <StatGrid label="نسب المشاكل">
              <StatCard label="تعذّر التسليم أو ضياع" value={percentOf(s.rates.failedRate)} hint={`${s.rates.failed} شحنة`} />
              <StatCard label="تلف في الطريق" value={percentOf(s.rates.damageRate)} hint={`${s.rates.damage} طلب`} />
              <StatCard label="مرتجعات" value={percentOf(s.rates.returnRate)} hint={`${s.rates.returns} طلب`} />
              <StatCard label="رجعت للمرسل" value={s.rates.returned} />
            </StatGrid>
          </DetailSection>

          <DetailSection title="رسوم الشحن المحصّلة مقابل التكلفة الفعلية">
            <StatGrid label="الرسوم والتكلفة">
              <StatCard label="رسوم محصّلة من العملاء" value={sarLabel(s.fees.collected)} hint={`${s.fees.shipmentsWithFee} طلب مدفوع`} />
              {s.fees.cost !== null ? (
                <>
                  <StatCard label="تكلفة الشحن الفعلية" value={sarLabel(s.fees.cost)} hint={`${s.fees.costed} شحنة مسجلة التكلفة`} />
                  <StatCard label="الفرق" value={sarLabel(s.fees.collected - s.fees.cost)} />
                </>
              ) : null}
            </StatGrid>
            {s.fees.cost === null ? (
              <p className="adm-rp-note">
                تكلفة الشحن الفعلية والفرق تظهر للقائد وحده.
              </p>
            ) : (
              <p className="adm-rp-note">التكلفة تشمل مواد التغليف حين تُسجَّل مع الشحنة. الشحنات بلا تكلفة مسجلة لا تدخل المقارنة.</p>
            )}
          </DetailSection>

          <DetailSection title="من الدفع لاستلام الناقل لكل مصدر">
            {s.handoff.length === 0 ? (
              <p className="adm-ch-empty">ما فيه شحنة استلمها الناقل في هذي الفترة.</p>
            ) : (
              <table className="adm-rp-table">
                <caption className="visually-hidden">من الدفع إلى استلام الناقل لكل مصدر</caption>
                <thead>
                  <tr>
                    <th scope="col">المصدر</th>
                    <th scope="col">الشحنات</th>
                    <th scope="col">المتوسط (ساعات)</th>
                    <th scope="col">سُلّمت للناقل يوم دفعها</th>
                  </tr>
                </thead>
                <tbody>
                  {s.handoff.map((h) => (
                    <tr key={h.origin}>
                      <th scope="row">{h.origin}</th>
                      <td>{h.count}</td>
                      <td>{h.avgHours}</td>
                      <td>
                        {h.sameDay} ({percentOf(h.sameDayRate)})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </DetailSection>

          <DetailSection title="التحويل حسب طريقة الاستلام">
            <BarChart
              label="نسبة الدفع من الطلبات حسب طريقة الاستلام"
              items={s.conversion.map((c) => ({ key: c.key, label: `${c.label} (${c.paid} من ${c.submitted})`, value: c.rate ?? 0, display: percentOf(c.rate) }))}
            />
          </DetailSection>

          <DetailSection title="التقييمات">
            {rv.count === 0 ? (
              <p className="adm-ch-empty">ما وصلت تقييمات في هذي الفترة.</p>
            ) : (
              <StatGrid label="متوسط التقييم بأبعاده">
                <StatCard label="القطعة" value={rating(rv.part)} hint="من 5" />
                <StatCard label="التغليف" value={rating(rv.packing)} hint="من 5" />
                <StatCard label="التوصيل" value={rating(rv.delivery)} hint="من 5" />
                <StatCard label="الأبعاد الثلاثة" value={rating(rv.overall)} hint={`${rv.count} تقييم`} />
              </StatGrid>
            )}
          </DetailSection>
        </>
      )}
    </>
  );
}
