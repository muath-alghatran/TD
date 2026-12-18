import type { Metadata } from "next";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";

const SECTION = sectionByKey("catalog");

export const metadata: Metadata = { title: SECTION.label };

/** الكتالوج (برومت v3.0 §5.6): كل ما في src/data قابل للتعديل بلا أسعار، بصلاحية edit_catalog */
export default async function CatalogPage() {
  await requireSection("catalog");
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <EmptyState icon="package" title="ما فيه تعديلات على الكتالوج بعد">
        الكتالوج الآن كما يعرضه الموقع. أي تعديل على القطع أو السيارات أو أطقم المفاتيح أو الخدمات يوصل الموقع خلال ثوانٍ، ويبقى له سجل ونسخة سابقة تُسترجع.
      </EmptyState>
    </>
  );
}
