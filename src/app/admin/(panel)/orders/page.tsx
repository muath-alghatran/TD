import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { adminHref } from "@/components/admin/shell/surface";

const SECTION = sectionByKey("orders");

export const metadata: Metadata = { title: SECTION.label };

/** الطلبات (برومت v3.0 §5.3): قائمة واحدة لكل الأنواع بـ DataTable، وصفحة الطلب بـ DetailLayout */
export default async function OrdersPage() {
  await requireSection("orders");
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <EmptyState
        icon="clipboardList"
        title="ما وصلت طلبات بعد"
        actions={
          <Link href={adminHref("/")} className="btn btn-secondary">
            ارجع لليوم
          </Link>
        }
      >
        أول طلب يرسله عميل من الموقع يظهر هنا خلال ثوانٍ، ومعه نوعه ومرحلته والوقت الباقي على وعد الرد. افتحه لتعتمده أو تطلب تسعيره من القائد.
      </EmptyState>
    </>
  );
}
