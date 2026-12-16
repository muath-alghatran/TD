import type { Metadata } from "next";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";

const SECTION = sectionByKey("users");

export const metadata: Metadata = { title: SECTION.label };

/** المستخدمون والصلاحيات والمراقبة (برومت v3.0 §5.9، للقائد وحده) */
export default async function UsersPage() {
  await requireSection("users");
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <EmptyState icon="userCog" title="ما فيه مشرفون بعد">
        أنشئ حساب مشرف باسم مستخدم وكلمة مرور مؤقتة، واختر صلاحياته من المصفوفة. أول دخول له يطلب تغيير كلمة المرور، وأفعاله تظهر في سجل النشاط.
      </EmptyState>
    </>
  );
}
