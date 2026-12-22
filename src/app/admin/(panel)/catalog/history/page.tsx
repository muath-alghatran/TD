import type { Metadata } from "next";
import { VersionHistory } from "@/components/admin/catalog/VersionHistory";
import { TabLinks } from "@/components/admin/kit/TabLinks";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { loadOptions, loadRecentVersions } from "@/lib/db/admin/catalog";
import { CATALOG_RESOURCES, resourceByTable } from "@/lib/validation/admin/catalog";

export const metadata: Metadata = { title: "سجل تعديلات الكتالوج" };

/** آخر تعديلات الكتالوج كلها (أو مورد واحد ?table=) مع «استرجع هذه النسخة»، ومنها استرجاع المحذوف */
export default async function CatalogHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireSection("catalog");
  const raw = (await searchParams).table;
  const table = typeof raw === "string" && resourceByTable(raw) ? raw : undefined;
  const [entries, options] = await Promise.all([
    loadRecentVersions(db, { table, limit: 80 }),
    loadOptions(db, ["systems", "categories", "zones", "services", "vehicles", "generations"]),
  ]);
  return (
    <>
      <PageHeader
        title="سجل تعديلات الكتالوج"
        description="كل تعديل بقديمه وجديده ومن عدّله ومتى. «استرجع هذه النسخة» يرجّع الصف كما كان قبل التعديل، حتى لو انحذف."
      />
      <div className="adm-cat-tabs">
        <TabLinks
          label="تصفية السجل بالمورد"
          current={table ?? "all"}
          items={[
            { key: "all", href: adminHref("/catalog/history"), label: "الكل" },
            ...CATALOG_RESOURCES.map((r) => ({ key: r.table, href: adminHref(`/catalog/history?table=${r.table}`), label: r.label })),
          ]}
        />
      </div>
      <VersionHistory entries={entries} options={options} showRow />
    </>
  );
}
