import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogForm } from "@/components/admin/catalog/CatalogForm";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { loadOptions, sourcesOf } from "@/lib/db/admin/catalog";
import { resourceByKey } from "@/lib/validation/admin/catalog";

export const metadata: Metadata = { title: "إضافة للكتالوج" };

export default async function CatalogNewPage({ params }: { params: Promise<{ resource: string }> }) {
  const { db } = await requireSection("catalog");
  const resource = resourceByKey((await params).resource);
  if (!resource || !resource.canCreate) notFound();
  const options = await loadOptions(db, sourcesOf(resource));
  return (
    <>
      <PageHeader
        title={`إضافة ${resource.singular}`}
        description="بعد الحفظ يوصل الموقع خلال ثوانٍ، ويبقى للصف سجل ونسخة تُسترجع."
        back={{ href: adminHref(`/catalog/${resource.key}`), label: resource.label }}
      />
      <section className="card adm-sec" aria-label={`نموذج ${resource.singular}`}>
        <CatalogForm resourceKey={resource.key} mode="create" row={null} rowKey={null} options={options} />
      </section>
    </>
  );
}
