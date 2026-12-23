import type { Metadata } from "next";
import { ContentTabs } from "@/components/admin/content/ContentTabs";
import { FaqManager } from "@/components/admin/content/FaqManager";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { loadFaq } from "@/lib/db/admin/content";

const SECTION = sectionByKey("content");

export const metadata: Metadata = { title: SECTION.label };

/** المحتوى (برومت v3.0 §5.6، بصلاحية edit_content): الأسئلة الشائعة، والتعديل يظهر في الموقع خلال ثوانٍ بلا نشر */
export default async function ContentPage() {
  const { db } = await requireSection("content");
  const faq = await loadFaq(db);
  return (
    <>
      <PageHeader title={SECTION.label} description="الأسئلة الشائعة ونصوص السطحة وقوالب الرسائل والسياسات والصور. كل حفظ يتحدث في الموقع خلال ثوانٍ، وكل تعديل له نسخة سابقة ترجعها." />
      <ContentTabs current="faq" />
      <FaqManager initial={faq.map((f) => ({ id: f.id, scopes: f.scopes, q: f.q, a: f.a, sort: f.sort }))} />
    </>
  );
}
