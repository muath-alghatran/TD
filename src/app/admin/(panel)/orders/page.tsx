import type { Metadata } from "next";
import { OrdersTable } from "@/components/admin/orders/OrdersTable";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { loadOrderList, loadOrderSettings } from "@/lib/db/admin/orders";
import { dbDriver } from "@/lib/db/driver";
import { can } from "@/lib/db/session";

const SECTION = sectionByKey("orders");

export const metadata: Metadata = { title: SECTION.label };

/**
 * الطلبات (برومت v3.0 §5.3): قائمة واحدة لكل الأنواع بفلاتر شرائح وعروض محفوظة، ومفاتيح ‎?view=‎ الثابتة
 * يربط بها قسم «اليوم» (new وawaiting_approval وawaiting_pricing وawaiting_payment وto_prepare
 * وwith_carrier وready). الجوال مخفي جزئياً لمن لا يملك «رؤية الجوال كاملاً».
 */
export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  const { session, db } = await requireSection("orders");
  const { view } = await searchParams;
  const settings = await loadOrderSettings(db);
  const rows = await loadOrderList(db, {
    canSeeFullPhone: can(session, "view_full_phone"),
    settings,
  });
  return (
    <>
      <PageHeader title={SECTION.label} description={SECTION.summary} />
      <OrdersTable
        rows={rows}
        driver={dbDriver()}
        initialView={typeof view === "string" ? view : null}
        isLeader={session.staff.role === "leader"}
      />
    </>
  );
}
