import type { Metadata } from "next";
import { ContentTabs } from "@/components/admin/content/ContentTabs";
import { PoliciesManager } from "@/components/admin/content/PoliciesManager";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { loadPolicies } from "@/lib/db/admin/content";

const SECTION = sectionByKey("content");

export const metadata: Metadata = { title: `السياسات — ${SECTION.label}` };

/** السياسات: مسودة يعدّلها المشرف ثم يعتمدها القائد، وبالاعتماد تختفي علامة «مسودة» من صفحتها */
export default async function ContentPoliciesPage() {
  const { db, staff } = await requireSection("content");
  const policies = await loadPolicies(db);
  return (
    <>
      <PageHeader title={SECTION.label} description="نصوص السياسات يكتبها المالك. تبقى «مسودة» في الموقع لين يعتمدها القائد، وأي تعديل بعد الاعتماد نسخة جديدة مسودة." />
      <ContentTabs current="policies" />
      <PoliciesManager
        canApprove={staff.role === "leader"}
        initial={policies.map((p) => ({ slug: p.slug, title: p.title, body: p.body, status: p.status, version: p.version, approved_at: p.approved_at }))}
      />
    </>
  );
}
