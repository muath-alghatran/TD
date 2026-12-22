import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { adminHref } from "@/components/admin/shell/surface";
import { PromiseQueue, TodayAlerts, TodayCounters, TodayTimeline } from "@/components/admin/today/TodayBoard";
import { TodayLive } from "@/components/admin/today/TodayLive";
import { loadToday } from "@/lib/db/admin/today";
import { dbDriver } from "@/lib/db/driver";

const SECTION = sectionByKey("today");

export const metadata: Metadata = { title: SECTION.label };

/**
 * «اليوم» (برومت v3.0 §5.2): العدادات وطابور وعد 12 ساعة وخط مواعيد اليوم والتنبيهات. كل شيء يُحسب وقت
 * القراءة من الطلبات (لا مهام مجدولة)، وتحدّث الصفحة نفسها خلال ثوانٍ لما يصل طلب جديد (TodayLive).
 */
export default async function TodayPage() {
  const { staff, db } = await requireSection("today");
  // المندوب لا يقرأ الطلبات ولا العملاء (is_staff في القاعدة لمكتب العمل وحده): مهامه تصله من دالة ترجع حقول
  // البوليصة وحدها (الملحق ب 6.5)، وهي المرحلة ب. حتى ذلك الحين صفحته بلا بيانات، لا لوحة أصفار.
  if (staff.role === "agent") {
    return (
      <>
        <PageHeader title={SECTION.label} description="مهام المندوب: الاستلام من المورد والتسليم للناقل." />
        <EmptyState icon="inbox" title="ما فيه مهام هنا الآن">
          <p>مهام المندوب تنزل في هذه الصفحة في المرحلة القادمة. حتى ذلك الحين يوصلك طلب القطعة من المشرف مباشرة.</p>
        </EmptyState>
      </>
    );
  }
  const data = await loadToday(db, staff);
  const cashAccess = staff.role === "leader" || staff.role === "supervisor";
  return (
    <>
      <PageHeader
        title={SECTION.label}
        description={SECTION.summary}
        actions={
          cashAccess ? (
            <Link href={adminHref("/cash")} className="btn btn-secondary">
              أغلق كاش اليوم
            </Link>
          ) : null
        }
      />
      <TodayLive driver={dbDriver()} />
      <TodayCounters data={data} />
      <div className="adm-today-cols">
        <div className="adm-today-col">
          <PromiseQueue data={data} />
          <TodayTimeline data={data} />
        </div>
        <div className="adm-today-col">
          <TodayAlerts data={data} />
        </div>
      </div>
    </>
  );
}
