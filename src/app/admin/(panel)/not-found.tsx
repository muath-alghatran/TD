import Link from "next/link";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { adminHref } from "@/components/admin/shell/surface";

/** صفحة غير موجودة أو قسم ليس ضمن صلاحيات الموظف (requireSection ← notFound): داخل هيكل اللوحة */
export default function PanelNotFound() {
  return (
    <>
      <PageHeader title="الصفحة غير متاحة" />
      <EmptyState
        icon="info"
        title="ما لقينا هذي الصفحة في لوحتك"
        actions={
          <Link href={adminHref("/")} className="btn btn-primary">
            ارجع لليوم
          </Link>
        }
      >
        الرابط غير صحيح، أو القسم ليس ضمن صلاحيات حسابك. إذا تحتاجه اطلبه من القائد.
      </EmptyState>
    </>
  );
}
