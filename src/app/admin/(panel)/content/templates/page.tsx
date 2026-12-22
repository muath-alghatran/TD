import type { Metadata } from "next";
import { ContentTabs } from "@/components/admin/content/ContentTabs";
import { TemplatesManager } from "@/components/admin/content/TemplatesManager";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { loadTemplates } from "@/lib/db/admin/content";

const SECTION = sectionByKey("content");

export const metadata: Metadata = { title: `قوالب الرسائل — ${SECTION.label}` };

/** قوالب رسائل واتساب لعميل الطلب: يرسلها المشرف من صفحة الطلب برابط جاهز، والمتغيرات المعروفة فقط */
export default async function ContentTemplatesPage() {
  const { db } = await requireSection("content");
  const templates = await loadTemplates(db);
  return (
    <>
      <PageHeader title={SECTION.label} description="نص الرسائل اللي يجهزها النظام لعميل الطلب. المتغيرات بين أقواس مثل {name} تتعبى من بيانات الطلب." />
      <ContentTabs current="templates" />
      <TemplatesManager initial={templates.map((t) => ({ key: t.key, name: t.name, body: t.body }))} />
    </>
  );
}
