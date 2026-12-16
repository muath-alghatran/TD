import type { Metadata } from "next";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";

const SECTION = sectionByKey("settings");

export const metadata: Metadata = { title: SECTION.label };

/** الإعدادات (برومت v3.0 §5.11، للقائد وحده): كل إعداد يبدأ بالسلوك الحالي */
export default async function SettingsPage() {
  await requireSection("settings");
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <EmptyState icon="cog" title="الإعدادات على قيمها الأولى">
        بيانات المركز والدوام والمهل والتوصيل والضريبة تبدأ بالسلوك الحالي للموقع. أي تغيير هنا يسري على الموقع واللوحة معاً، ويُسجَّل باسمك بقيمته قبل وبعد.
      </EmptyState>
    </>
  );
}
