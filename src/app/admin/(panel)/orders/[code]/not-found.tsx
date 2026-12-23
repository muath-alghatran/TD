import Link from "next/link";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { adminHref } from "@/components/admin/shell/surface";

/** رمز طلب ما له وجود (أو ما تقدر تفتحه) */
export default function OrderNotFound() {
  return (
    <>
      <PageHeader title="ما لقينا هذا الطلب" />
      <EmptyState
        icon="search"
        title="الرمز غير موجود"
        actions={
          <Link href={adminHref("/orders")} className="btn btn-secondary">
            ارجع لقائمة الطلبات
          </Link>
        }
      >
        تأكد من الرمز (يبدأ بـ TD-) أو ابحث عن الطلب بجوال العميل من قائمة
        الطلبات.
      </EmptyState>
    </>
  );
}
