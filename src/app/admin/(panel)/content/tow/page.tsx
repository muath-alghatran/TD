import type { Metadata } from "next";
import { ContentTabs } from "@/components/admin/content/ContentTabs";
import { TowTexts } from "@/components/admin/content/TowTexts";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { loadTow } from "@/lib/db/admin/content";

const SECTION = sectionByKey("content");

export const metadata: Metadata = { title: `نصوص السطحة — ${SECTION.label}` };

/** نصوص السطحة (site.tow_policy وtow_scope وtow_excludes): سياستها ونطاقها والمستثنى منها */
export default async function ContentTowPage() {
  const { db } = await requireSection("content");
  const tow = await loadTow(db);
  return (
    <>
      <PageHeader title={SECTION.label} description="نصوص السطحة اللي يقراها العميل في الموقع وفي أسئلة الدعم." />
      <ContentTabs current="tow" />
      {tow ? (
        <TowTexts initial={{ tow_policy: tow.tow_policy, tow_scope: tow.tow_scope, tow_excludes: tow.tow_excludes }} />
      ) : (
        <EmptyState icon="truck" title="بيانات المركز غير مهيأة">
          نصوص السطحة تنحفظ في صف بيانات المركز، وهو ما انقرأ. حدّث الصفحة، وإذا استمر تواصل مع القائد.
        </EmptyState>
      )}
    </>
  );
}
