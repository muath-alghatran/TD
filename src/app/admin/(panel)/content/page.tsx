import type { Metadata } from "next";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";

const SECTION = sectionByKey("content");

export const metadata: Metadata = { title: SECTION.label };

/** المحتوى (برومت v3.0 §5.6): الأسئلة والسياسات وقوالب الرسائل ومكتبة الصور، بصلاحية edit_content */
export default async function ContentPage() {
  await requireSection("content");
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <EmptyState icon="fileText" title="ما فيه تعديلات على المحتوى بعد">
        الأسئلة الشائعة والسياسات وقوالب الرسائل كما في الموقع الآن. السياسة تبقى بعلامة «مسودة» حتى يعتمدها القائد، والصورة لا تُرفع بلا نص بديل.
      </EmptyState>
    </>
  );
}
