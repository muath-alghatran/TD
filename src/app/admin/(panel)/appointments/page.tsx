import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { adminHref } from "@/components/admin/shell/surface";

const SECTION = sectionByKey("appointments");

export const metadata: Metadata = { title: SECTION.label };

/** المواعيد: مواعيد الحجز والمفاتيح والتصفية بعد اعتمادها، والسعة لكل مجموعة خدمة، والتأجيل */
export default async function AppointmentsPage() {
  await requireSection("appointments");
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <EmptyState
        icon="calendar"
        title="ما فيه مواعيد محجوزة"
        actions={
          <Link href={adminHref("/orders")} className="btn btn-secondary">
            افتح الطلبات
          </Link>
        }
      >
        الموعد يظهر هنا بيومه ووقته بعد اعتماد طلبه من «الطلبات»: الحجز والمفاتيح والتصفية، كل مجموعة خدمة في خطها.
      </EmptyState>
    </>
  );
}
