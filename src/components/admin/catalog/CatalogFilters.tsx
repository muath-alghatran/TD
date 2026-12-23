import Link from "next/link";
import { adminHref } from "../shell/surface";
import type { ListPage } from "@/lib/db/admin/catalog";
import { fieldOf, type ResourceDef } from "@/lib/validation/admin/catalog";
import { optionsOf, type OptionsBySource } from "./format";

/** مرشحات القائمة في الرابط: ?q=…&f_<حقل>=…&page=… (تعمل بلا JavaScript وتُشارَك بالرابط) */
export interface ListParams {
  q: string;
  filters: Record<string, string>;
  page: number;
}

export function parseListParams(resource: ResourceDef, raw: Record<string, string | string[] | undefined>): ListParams {
  const one = (k: string) => {
    const v = raw[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const filters: Record<string, string> = {};
  for (const key of resource.filters) {
    const v = one(`f_${key}`).trim();
    if (v) filters[key] = v;
  }
  return { q: one("q").trim().slice(0, 80), filters, page: Math.max(1, Number.parseInt(one("page"), 10) || 1) };
}

function listHref(resource: ResourceDef, params: ListParams, page: number): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  for (const [k, v] of Object.entries(params.filters)) search.set(`f_${k}`, v);
  if (page > 1) search.set("page", String(page));
  const query = search.toString();
  return adminHref(`/catalog/${resource.key}${query ? `?${query}` : ""}`);
}

/**
 * شريط البحث والمرشحات فوق الجدول وترقيم الصفحات تحته. نموذج GET عادي: يعمل قبل الترطيب وبعده.
 * rows هي كل صفوف المورد (لقيم المرشحات النصية كاسم الشركة).
 */
export function CatalogFilters({
  resource,
  params,
  options,
  distinct,
}: {
  resource: ResourceDef;
  params: ListParams;
  options: OptionsBySource;
  /** قيم مميزة لمرشحات الحقول النصية */
  distinct: Record<string, string[]>;
}) {
  const active = params.q !== "" || Object.keys(params.filters).length > 0;
  return (
    <form method="get" action={adminHref(`/catalog/${resource.key}`)} className="adm-cat-filters" role="search" aria-label={`بحث في ${resource.label}`}>
      <div className="adm-field adm-cat-q">
        <label className="label" htmlFor="cat-q">
          ابحث في {resource.label}
        </label>
        <input id="cat-q" name="q" type="search" className="input" defaultValue={params.q} placeholder="الاسم أو المرادف أو المفتاح" autoComplete="off" enterKeyHint="search" />
      </div>
      {resource.filters.map((key) => {
        const field = fieldOf(resource, key);
        if (!field) return null;
        const choices: { value: string; label: string }[] =
          field.kind === "bool"
            ? [
                { value: "true", label: "نعم" },
                { value: "false", label: "لا" },
              ]
            : field.kind === "select"
              ? [...optionsOf(field, options)]
              : (distinct[key] ?? []).map((v) => ({ value: v, label: v }));
        const id = `cat-f-${key}`;
        return (
          <div key={key} className="adm-field">
            <label className="label" htmlFor={id}>
              {field.label}
            </label>
            <select id={id} name={`f_${key}`} className="input" defaultValue={params.filters[key] ?? ""}>
              <option value="">الكل</option>
              {field.nullable ? <option value="none">بلا</option> : null}
              {choices.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        );
      })}
      <div className="adm-cat-filter-actions">
        <button type="submit" className="btn btn-secondary">
          طبّق البحث
        </button>
        {active ? (
          <Link href={adminHref(`/catalog/${resource.key}`)} className="btn btn-ghost">
            امسح البحث والمرشحات
          </Link>
        ) : null}
      </div>
    </form>
  );
}

/** عدّاد النتائج وروابط الصفحات */
export function CatalogPager({ resource, params, page }: { resource: ResourceDef; params: ListParams; page: ListPage }) {
  return (
    <nav className="adm-cat-pager" aria-label="صفحات القائمة">
      <p className="adm-cat-count" role="status">
        {page.total === page.all ? `${page.total} في ${resource.label}` : `${page.total} من ${page.all}`}
        {page.pages > 1 ? ` · الصفحة ${page.page} من ${page.pages}` : ""}
      </p>
      {page.pages > 1 ? (
        <div className="adm-cat-pages">
          {page.page > 1 ? (
            <Link className="btn btn-secondary" href={listHref(resource, params, page.page - 1)} rel="prev">
              السابق
            </Link>
          ) : null}
          {page.page < page.pages ? (
            <Link className="btn btn-secondary" href={listHref(resource, params, page.page + 1)} rel="next">
              التالي
            </Link>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}
