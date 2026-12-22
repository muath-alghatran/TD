import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { ActivityTable } from "@/components/admin/users/ActivityTable";
import { UsersTabs } from "@/components/admin/users/UsersTabs";
import { ENTITY_LABELS, entityLabel } from "@/components/admin/users/activity-format";
import { loadActivity, loadActivityEntities, loadStaffMembers } from "@/lib/db/admin/users";
import { ACTIVITY_PAGE_SIZE, parseActivityQuery, type ActivityFilters } from "@/lib/validation/admin/users";

export const metadata: Metadata = { title: "سجل النشاط" };

function query(f: ActivityFilters, page: number): string {
  const p = new URLSearchParams();
  if (f.actor) p.set("actor", f.actor);
  if (f.entity) p.set("entity", f.entity);
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** سجل النشاط (برومت v3.0 §5.9): كل كتابة بالقيمة قبل وبعد، بفلاتر الموظف والنوع والتاريخ، وتصدير CSV */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireSection("users");
  const filters = parseActivityQuery(await searchParams);
  const [page, staff, entities] = await Promise.all([loadActivity(db, filters), loadStaffMembers(db), loadActivityEntities(db)]);
  const base = adminHref("/users/activity");
  const filtered = !!(filters.actor || filters.entity || filters.from || filters.to);
  const entityOptions = [...new Set([...Object.keys(ENTITY_LABELS), ...entities])].sort((a, b) => entityLabel(a).localeCompare(entityLabel(b), "ar"));

  return (
    <>
      <PageHeader title="المستخدمون والصلاحيات" description="كل كتابة في اللوحة باسم فاعلها ووقتها وقيمتها قبل وبعد. افتح السطر لتشوف التفاصيل." />
      <UsersTabs current="activity" />

      <form method="get" action={base} className="adm-ppl-filters" aria-label="فلاتر السجل">
        <label className="adm-ppl-filter">
          <span>الموظف</span>
          <select name="actor" className="select" defaultValue={filters.actor ?? ""}>
            <option value="">الكل</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.display_name}
              </option>
            ))}
          </select>
        </label>
        <label className="adm-ppl-filter">
          <span>النوع</span>
          <select name="entity" className="select" defaultValue={filters.entity ?? ""}>
            <option value="">الكل</option>
            {entityOptions.map((e) => (
              <option key={e} value={e}>
                {entityLabel(e)}
              </option>
            ))}
          </select>
        </label>
        <label className="adm-ppl-filter">
          <span>من تاريخ</span>
          <input type="date" name="from" className="input" defaultValue={filters.from ?? ""} dir="ltr" />
        </label>
        <label className="adm-ppl-filter">
          <span>إلى تاريخ</span>
          <input type="date" name="to" className="input" defaultValue={filters.to ?? ""} dir="ltr" />
        </label>
        <div className="adm-ppl-btns">
          <button type="submit" className="btn btn-primary">
            طبّق الفلاتر
          </button>
          {filtered ? (
            <Link className="btn btn-secondary" href={base}>
              امسح الفلاتر
            </Link>
          ) : null}
          <a className="btn btn-secondary" href={`${adminHref("/users/activity/export")}${query(filters, 1)}`} download>
            نزّل CSV
          </a>
        </div>
      </form>

      <ActivityTable rows={page.rows} filtered={filtered} />

      {filters.page > 1 || page.hasMore ? (
        <nav className="adm-ppl-pager" aria-label="الصفحات">
          {filters.page > 1 ? (
            <Link className="btn btn-secondary" href={`${base}${query(filters, filters.page - 1)}`} rel="prev">
              الأحدث
            </Link>
          ) : null}
          <span>
            صفحة {filters.page} · {ACTIVITY_PAGE_SIZE} فعل في الصفحة
          </span>
          {page.hasMore ? (
            <Link className="btn btn-secondary" href={`${base}${query(filters, filters.page + 1)}`} rel="next">
              الأقدم
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
