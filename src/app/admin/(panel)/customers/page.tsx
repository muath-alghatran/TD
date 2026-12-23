import type { Metadata } from "next";
import Link from "next/link";
import { CustomersTable } from "@/components/admin/customers/CustomersTable";
import { AdminIcon } from "@/components/admin/kit/AdminIcon";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { TabLinks } from "@/components/admin/kit/TabLinks";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { adminHref } from "@/components/admin/shell/surface";
import { searchCustomers } from "@/lib/db/admin/customers";
import { CUSTOMERS_PAGE_SIZE, parseCustomersQuery, type CustomerFilter } from "@/lib/validation/admin/customers";

const SECTION = sectionByKey("customers");

export const metadata: Metadata = { title: SECTION.label };

const FILTERS: readonly { key: CustomerFilter; label: string }[] = [
  { key: "all", label: "الكل" },
  { key: "ok", label: "عاديون" },
  { key: "blocked", label: "المحظورون" },
];

function queryString(q: string, filter: CustomerFilter, page: number): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (filter !== "all") params.set("f", filter);
  if (page > 1) params.set("page", String(page));
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** العملاء (برومت v3.0 §5.7): بحث بالجوال والاسم ورمز الطلب، والجوال كاملاً بصلاحية view_full_phone وإلا مخفي من القاعدة */
export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireSection("customers");
  const query = parseCustomersQuery(await searchParams);
  const result = await searchCustomers(db, query);
  const base = adminHref("/customers");
  const pages = Math.max(1, Math.ceil(result.total / CUSTOMERS_PAGE_SIZE));
  const link = (filter: CustomerFilter, page = 1) => `${base}${queryString(query.q, filter, page)}`;

  return (
    <>
      <PageHeader
        title={SECTION.label}
        description="ابحث بجوال العميل أو اسمه أو رمز طلبه، وافتح ملفه بسياراته وعناوينه وطلباته وفواتيره وتقييماته."
        meta={result.phone_full ? null : <span className="adm-ppl-sub">الجوال يظهر مخفياً جزئياً، ورؤيته كاملة بصلاحية «رؤية الجوال كاملاً» من القائد.</span>}
      />

      <form method="get" action={base} className="adm-ppl-search" role="search" aria-label="بحث العملاء">
        <label className="adm-ppl-search-field">
          <span className="visually-hidden">ابحث عن عميل</span>
          <AdminIcon name="search" size={18} />
          <input type="search" name="q" className="input" defaultValue={query.q} placeholder="جوال أو اسم أو رمز طلب (TD-00042)" maxLength={80} autoComplete="off" enterKeyHint="search" />
        </label>
        {query.filter !== "all" ? <input type="hidden" name="f" value={query.filter} /> : null}
        <button type="submit" className="btn btn-primary">
          ابحث
        </button>
      </form>

      <div className="adm-ppl-chips">
        <TabLinks label="تصفية العملاء" current={query.filter} items={FILTERS.map((f) => ({ key: f.key, href: link(f.key), label: f.label }))} />
        <span className="adm-ppl-count" aria-live="polite">
          {result.total.toLocaleString("en-US")} عميل
        </span>
      </div>

      <CustomersTable rows={result.rows} searching={query.q !== "" || query.filter !== "all"} />

      {pages > 1 ? (
        <nav className="adm-ppl-pager" aria-label="الصفحات">
          {query.page > 1 ? (
            <Link className="btn btn-secondary" href={link(query.filter, query.page - 1)} rel="prev">
              السابقة
            </Link>
          ) : null}
          <span>
            صفحة {query.page} من {pages}
          </span>
          {query.page < pages ? (
            <Link className="btn btn-secondary" href={link(query.filter, query.page + 1)} rel="next">
              التالية
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
