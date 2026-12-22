import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { PerformanceTable } from "@/components/admin/users/PerformanceTable";
import { UsersTabs } from "@/components/admin/users/UsersTabs";
import { deadlineSettingsFrom } from "@/components/requests/reply-promise";
import { getPublicSettings } from "@/lib/data";
import { loadPerformance } from "@/lib/db/admin/users";
import { DEFAULT_REPLY_WINDOW_HOURS } from "@/lib/domain/deadlines";
import { addCalendarDays, riyadhDate } from "@/lib/domain/working-hours";
import { parseActivityQuery } from "@/lib/validation/admin/users";

export const metadata: Metadata = { title: "أداء المشرفين" };

/** أداء المشرفين (برومت v3.0 §5.9): الطلبات التي عالجوها، ومتوسط الاعتماد مقابل وعد الرد، والإلغاءات وطلبات الخصم. الافتراضي آخر 30 يوماً */
export default async function PerformancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireSection("users");
  const params = parseActivityQuery(await searchParams);
  const today = riyadhDate(new Date());
  const to = params.to ?? today;
  const from = params.from ?? addCalendarDays(to, -29);
  const deadline = deadlineSettingsFrom(await getPublicSettings());
  const rows = await loadPerformance(db, { from, to }, deadline);
  const promiseHours = deadline.reply_window_hours ?? DEFAULT_REPLY_WINDOW_HOURS;

  return (
    <>
      <PageHeader title="المستخدمون والصلاحيات" description={`أداء كل موظف من ${from} إلى ${to}. الاعتماد «ضمن الوعد» يعني قبل موعد الرد (${promiseHours} ساعة بقاعدة الدوام).`} />
      <UsersTabs current="performance" />
      <form method="get" action={adminHref("/users/performance")} className="adm-ppl-filters" aria-label="فترة الأداء">
        <label className="adm-ppl-filter">
          <span>من تاريخ</span>
          <input type="date" name="from" className="input" defaultValue={from} dir="ltr" />
        </label>
        <label className="adm-ppl-filter">
          <span>إلى تاريخ</span>
          <input type="date" name="to" className="input" defaultValue={to} dir="ltr" />
        </label>
        <div className="adm-ppl-btns">
          <button type="submit" className="btn btn-primary">
            اعرض الفترة
          </button>
        </div>
      </form>
      <PerformanceTable rows={rows} promiseHours={promiseHours} />
    </>
  );
}
