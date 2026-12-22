import type { Metadata } from "next";
import { ContentTabs } from "@/components/admin/content/ContentTabs";
import { TABLE_LABELS } from "@/components/admin/content/content-format";
import { VersionsList } from "@/components/admin/content/VersionsList";
import { TabLinks } from "@/components/admin/kit/TabLinks";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { adminHref } from "@/components/admin/shell/surface";
import { loadVersions, RESTORABLE_TABLES, type RestorableTable } from "@/lib/db/admin/content";

const SECTION = sectionByKey("content");

export const metadata: Metadata = { title: `سجل التعديلات — ${SECTION.label}` };

/** سجل التعديلات: النسخة السابقة لكل تعديل في المحتوى، وتُسترجع بتأكيد. ?table= لجدول واحد */
export default async function ContentHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireSection("content");
  const raw = (await searchParams).table;
  const value = Array.isArray(raw) ? raw[0] : raw;
  const table = (RESTORABLE_TABLES as readonly string[]).includes(value ?? "") ? (value as RestorableTable) : null;
  const rows = await loadVersions(db, { table });
  return (
    <>
      <PageHeader title={SECTION.label} description="كل تعديل على الأسئلة والسياسات والقوالب ونصوص السطحة بنسخته السابقة. «رجّع هذي النسخة» يعيد الحال اللي قبل التعديل." />
      <ContentTabs current="history" />
      <TabLinks
        label="تصفية السجل"
        current={table ?? "all"}
        items={[
          { key: "all", href: adminHref("/content/history"), label: "الكل" },
          ...RESTORABLE_TABLES.map((t) => ({ key: t, href: adminHref(`/content/history?table=${t}`), label: TABLE_LABELS[t] })),
        ]}
      />
      <VersionsList rows={rows} canRestore />
    </>
  );
}
