import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogFilters, CatalogPager, parseListParams } from "@/components/admin/catalog/CatalogFilters";
import { CatalogTable } from "@/components/admin/catalog/CatalogTable";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { distinctValues, loadListPage, loadOptions, sourcesOf } from "@/lib/db/admin/catalog";
import { fieldOf, resourceByKey } from "@/lib/validation/admin/catalog";

export async function generateMetadata({ params }: { params: Promise<{ resource: string }> }): Promise<Metadata> {
  const resource = resourceByKey((await params).resource);
  return { title: resource?.label ?? "الكتالوج" };
}

/** قائمة مورد في الكتالوج: بحث ومرشحات وصفحات من الخادم (الرابط يحمل الحالة)، وفتح الصف للتعديل */
export default async function CatalogResourcePage({
  params,
  searchParams,
}: {
  params: Promise<{ resource: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { db } = await requireSection("catalog");
  const resource = resourceByKey((await params).resource);
  if (!resource) notFound();
  const query = parseListParams(resource, await searchParams);
  const [{ page, all }, options] = await Promise.all([loadListPage(db, resource, query), loadOptions(db, sourcesOf(resource))]);
  const distinct: Record<string, string[]> = {};
  for (const key of resource.filters) {
    const f = fieldOf(resource, key);
    if (f && f.kind === "text") distinct[key] = distinctValues(all, key);
  }
  return (
    <>
      <PageHeader
        title={resource.label}
        description={resource.description}
        actions={
          resource.canCreate ? (
            <Link className="btn btn-primary" href={adminHref(`/catalog/${resource.key}/new`)}>
              أضف {resource.singular}
            </Link>
          ) : null
        }
      />
      <CatalogFilters resource={resource} params={query} options={options} distinct={distinct} />
      <CatalogTable resourceKey={resource.key} rows={page.rows} options={options} filtered={query.q !== "" || Object.keys(query.filters).length > 0} />
      <CatalogPager resource={resource} params={query} page={page} />
    </>
  );
}
