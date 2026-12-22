import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { NewShipmentForm } from "@/components/admin/shipping/NewShipmentForm";
import { adminHref } from "@/components/admin/shell/surface";
import { loadNewShipmentContext } from "@/lib/db/admin/shipping";
import { requireStaff } from "@/lib/db/session";

export const metadata: Metadata = { title: "أنشئ الشحنة" };

/** «أنشئ الشحنة» (/admin/shipping/new?order=TD-…): بصلاحية الشحن، وشحنة واحدة لطلب العميل */
export default async function NewShipmentPage({ searchParams }: { searchParams: Promise<{ order?: string | string[] }> }) {
  const { db } = await requireStaff("ship");
  const raw = (await searchParams).order;
  const code = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? "";
  const back = { href: adminHref("/shipping"), label: "الشحن" };
  const context = code ? await loadNewShipmentContext(db, code) : null;

  if (!context) {
    return (
      <>
        <PageHeader title="أنشئ الشحنة" back={back} />
        <EmptyState
          icon="truck"
          title={code ? "ما لقينا الطلب" : "اختر الطلب أول"}
          actions={<Link href={adminHref("/orders")} className="btn btn-secondary">افتح الطلبات</Link>}
        >
          افتح طلب توصيل مدفوعاً من قائمة الطلبات واضغط «أنشئ الشحنة»، أو ادخل برابط الطلب: /admin/shipping/new?order=TD-…
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="أنشئ الشحنة"
        description={`الطلب ${context.order.code} · ${context.order.customer_name}${context.order.city_name ? ` · ${context.order.city_name}` : ""}`}
        back={{ href: adminHref(`/orders/${context.order.code}`), label: "الطلب" }}
      />
      {context.blocked ? (
        <EmptyState
          icon="truck"
          title="ما نقدر ننشئ الشحنة الحين"
          actions={
            <>
              {context.existing_shipment_id ? (
                <Link href={adminHref(`/shipping/${context.existing_shipment_id}`)} className="btn btn-primary">افتح الشحنة</Link>
              ) : null}
              <Link href={adminHref(`/orders/${context.order.code}`)} className="btn btn-secondary">ارجع للطلب</Link>
            </>
          }
        >
          {context.blocked}
        </EmptyState>
      ) : (
        <NewShipmentForm context={context} />
      )}
    </>
  );
}
