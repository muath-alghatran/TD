import type { Metadata } from "next";
import Link from "next/link";
import { AppointmentsBoard } from "@/components/admin/appointments/AppointmentsBoard";
import { AdminIcon } from "@/components/admin/kit/AdminIcon";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { adminHref } from "@/components/admin/shell/surface";
import { loadAppointments } from "@/lib/db/admin/appointments";
import { addCalendarDays, formatRiyadhDay } from "@/lib/domain/working-hours";

const SECTION = sectionByKey("appointments");

export const metadata: Metadata = { title: SECTION.label };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | null {
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

function link(view: "day" | "week", date: string, today: string): string {
  const q = new URLSearchParams();
  if (view === "week") q.set("view", "week");
  if (date !== today) q.set("date", date);
  const qs = q.toString();
  return adminHref(`/appointments${qs ? `?${qs}` : ""}`);
}

/**
 * المواعيد: يوم أو أسبوع لكل مجموعة خدمة بالسعة من الإعداد، ومواعيد الحجز والمفاتيح والتصفية المعتمدة
 * والمقترحة، والتأجيل بتأكيد لمن يملك الاعتماد. التاريخ والعرض في الرابط (‎?date=‎ و‎?view=week‎) فيُشارَك
 * ويعمل زر الرجوع.
 */
export default async function AppointmentsPage({ searchParams }: { searchParams: SearchParams }) {
  const { staff, db } = await requireSection("appointments");
  const params = await searchParams;
  const view = first(params.view) === "week" ? "week" : "day";
  const data = await loadAppointments(db, { view, date: first(params.date) }, staff);
  const { date, today } = data;
  const canApprove = staff.role === "leader" || staff.permissions.includes("approve");

  const step = view === "week" ? 7 : 1;
  const range = view === "week" ? `${formatRiyadhDay(data.days[0].date)} إلى ${formatRiyadhDay(data.days[data.days.length - 1].date)}` : formatRiyadhDay(date);
  const nav = [
    { label: view === "week" ? "الأسبوع السابق" : "اليوم السابق", href: link(view, addCalendarDays(date, -step), today), icon: "chevronRight" as const },
    { label: view === "week" ? "الأسبوع القادم" : "اليوم القادم", href: link(view, addCalendarDays(date, step), today), icon: "chevronLeft" as const },
  ];

  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} meta={<span className="adm-appt-range">{range}</span>} />
      <nav className="adm-appt-bar" aria-label="تنقل المواعيد">
        <div className="layers adm-tablinks">
          <Link href={link("day", date, today)} className="lay" aria-current={view === "day" ? "page" : undefined}>
            يوم
          </Link>
          <Link href={link("week", date, today)} className="lay" aria-current={view === "week" ? "page" : undefined}>
            أسبوع
          </Link>
        </div>
        <div className="adm-appt-step">
          <Link href={nav[0].href} className="btn btn-secondary adm-appt-arrow" aria-label={nav[0].label}>
            <AdminIcon name={nav[0].icon} size={18} strokeWidth={2} />
          </Link>
          <Link href={link(view, today, today)} className="btn btn-secondary" aria-disabled={date === today}>
            اليوم
          </Link>
          <Link href={nav[1].href} className="btn btn-secondary adm-appt-arrow" aria-label={nav[1].label}>
            <AdminIcon name={nav[1].icon} size={18} strokeWidth={2} />
          </Link>
          <form method="get" action={adminHref("/appointments")} className="adm-appt-jump">
            {view === "week" ? <input type="hidden" name="view" value="week" /> : null}
            <label className="visually-hidden" htmlFor="appt-date">
              انتقل إلى تاريخ
            </label>
            <input id="appt-date" name="date" type="date" className="input" defaultValue={date} />
            <button type="submit" className="btn btn-secondary">
              اذهب للتاريخ
            </button>
          </form>
        </div>
      </nav>
      <AppointmentsBoard data={data} canApprove={canApprove} />
    </>
  );
}
