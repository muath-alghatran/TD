import type { Metadata } from "next";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";

const SECTION = sectionByKey("customers");

export const metadata: Metadata = { title: SECTION.label };

/** العملاء (برومت v3.0 §5.7): البحث وملف العميل، والجوال كاملاً بصلاحية view_full_phone */
export default async function CustomersPage() {
  await requireSection("customers");
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <EmptyState icon="users" title="ما فيه عملاء بعد">
        كل عميل يدخل الموقع برقم جواله يصير له ملف هنا. للوصول لعميل بسرعة اضغط <kbd className="adm-kbd">/</kbd> واكتب جواله أو رمز طلبه.
      </EmptyState>
    </>
  );
}
