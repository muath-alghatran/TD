import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { adminHref } from "@/components/admin/shell/surface";

const SECTION = sectionByKey("shipping");

export const metadata: Metadata = { title: SECTION.label };

/** الشحن (برومت v3.0 §5.5): الشحنات اليدوية بنسخة الافتتاح، وما يحتاج مراجعة اليوم */
export default async function ShippingPage() {
  await requireSection("shipping");
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <EmptyState
        icon="truck"
        title="ما فيه شحنات بعد"
        actions={
          <Link href={adminHref("/orders")} className="btn btn-secondary">
            افتح الطلبات
          </Link>
        }
      >
        بعد اعتماد طلب توصيل ودفعه، أنشئ شحنته من صفحة الطلب: الناقل ورقم التتبع، والكراتين بأوزانها وأبعادها، وصور القطعة والكرتون. الشحنة تظهر هنا بحالتها.
      </EmptyState>
    </>
  );
}
