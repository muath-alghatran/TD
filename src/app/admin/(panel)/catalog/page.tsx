import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { AdminIcon, type AdminIconName } from "@/components/admin/kit/AdminIcon";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { adminHref } from "@/components/admin/shell/surface";
import { loadCounts } from "@/lib/db/admin/catalog";
import { CATALOG_GROUPS, CATALOG_RESOURCES } from "@/lib/validation/admin/catalog";

const SECTION = sectionByKey("catalog");

export const metadata: Metadata = { title: SECTION.label };

const GROUP_ICON: Record<string, AdminIconName> = { parts: "cog", vehicles: "car", keys: "key", booking: "calendarCheck", offers: "tag" };

/** الكتالوج (برومت v3.0 §5.6): كل ما في src/data قابل للتعديل بلا أسعار، بصلاحية edit_catalog */
export default async function CatalogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireSection("catalog");
  // البحث الشامل يرسل /catalog?part=<مفتاح القطعة> لمن لا يرى الأسعار: يفتح صف نوع القطعة نفسه
  const part = (await searchParams).part;
  if (typeof part === "string" && /^[a-z0-9_]{1,60}$/.test(part)) redirect(adminHref(`/catalog/types/${part}`));
  const counts = new Map((await loadCounts(db)).map((c) => [c.key, c]));
  return (
    <>
      <PageHeader
        title={SECTION.label}
        description="القطع والسيارات وأطقم المفاتيح وخدمات الحجز والتصفية. أي تعديل يوصل الموقع خلال ثوانٍ، وله سجل ونسخة سابقة تُسترجع. الأسعار والضمان للقائد في قسم الأسعار."
        actions={
          <Link className="btn btn-secondary" href={adminHref("/catalog/history")}>
            سجل التعديلات
          </Link>
        }
      />
      <div className="adm-cat-overview">
        {CATALOG_GROUPS.map((group) => (
          <section key={group.key} className="card adm-sec" aria-labelledby={`cat-g-${group.key}`}>
            <div className="adm-sec-hd">
              <h2 id={`cat-g-${group.key}`} className="adm-sec-title">
                <AdminIcon name={GROUP_ICON[group.key] ?? "package"} size={20} /> {group.label}
              </h2>
            </div>
            <ul className="adm-cat-res-list">
              {CATALOG_RESOURCES.filter((r) => r.group === group.key).map((r) => {
                const c = counts.get(r.key);
                return (
                  <li key={r.key}>
                    <Link href={adminHref(`/catalog/${r.key}`)} className="adm-cat-res">
                      <span className="adm-cat-res-name">{r.label}</span>
                      <span className="adm-cat-res-count">
                        {c?.count ?? 0}
                        {c?.hidden ? <span className="adm-cat-res-hidden"> · {c.hidden} غير ظاهر</span> : null}
                      </span>
                      <span className="adm-pc-sub">{r.description}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
