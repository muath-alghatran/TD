import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { canSeeSection } from "@/components/admin/shell/access";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { adminHref } from "@/components/admin/shell/surface";

const SECTION = sectionByKey("today");

export const metadata: Metadata = { title: SECTION.label };

/** «اليوم» (برومت v3.0 §5.2): العدادات وطابور وعد 12 ساعة وخط المواعيد والتنبيهات — يبنيها وكيل القسم */
export default async function TodayPage() {
  const { staff } = await requireSection("today");
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <EmptyState
        icon="inbox"
        title="ما فيه شيء ينتظرك الآن"
        actions={
          canSeeSection(staff, "orders") ? (
            <Link href={adminHref("/orders")} className="btn btn-secondary">
              افتح الطلبات
            </Link>
          ) : null
        }
      >
        أول ما يوصل طلب تظهر هنا عداداته ووقت الرد الباقي، مرتبة بالأقرب انتهاءً. فعّل صوت التنبيه من الجرس فوق ليوصلك الطلب الجديد فوراً.
      </EmptyState>
    </>
  );
}
