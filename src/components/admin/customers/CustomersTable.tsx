"use client";

import Link from "next/link";
import { Chip } from "@/components/admin/kit/Chip";
import { DataTable, type DataTableColumn } from "@/components/admin/kit/DataTable";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { formatDay } from "@/components/admin/kit/time";
import { useAdminHref } from "@/components/admin/shell/AdminHref";
import type { AdminCustomerListRow } from "@/lib/db/types";

/**
 * قائمة العملاء (برومت v3.0 §5.7). البحث والفلتر والصفحة في الخادم (الرابط)، فالجدول يعرض صفحته فقط.
 * الجوال يصل مخفياً جزئياً من القاعدة ما لم تكن للجلسة view_full_phone، فلا يقرر المتصفح شيئاً.
 */
export function CustomersTable({ rows, searching }: { rows: readonly AdminCustomerListRow[]; searching: boolean }) {
  const href = useAdminHref();
  const columns: DataTableColumn<AdminCustomerListRow>[] = [
    {
      key: "name",
      header: "العميل",
      card: "title",
      cell: (r) => (
        <>
          <b>{r.name?.trim() || "بلا اسم"}</b>
          <span className="adm-cell-sub t-data" dir="ltr">
            {r.phone}
          </span>
        </>
      ),
    },
    { key: "orders", header: "الطلبات", card: "meta", numeric: true, cell: (r) => r.orders_count },
    {
      key: "open",
      header: "المفتوحة",
      card: "meta",
      numeric: true,
      cell: (r) => (r.open_orders > 0 ? <Chip tone="live">{r.open_orders}</Chip> : 0),
    },
    { key: "last", header: "آخر طلب", card: "meta", cell: (r) => (r.last_order_at ? formatDay(r.last_order_at) : "—") },
    { key: "since", header: "سجّل في", card: "hidden", cell: (r) => formatDay(r.created_at) },
    { key: "state", header: "الحالة", card: "badge", cell: (r) => (r.blocked ? <Chip tone="dashed" icon="alertTriangle">محظور</Chip> : <Chip tone="neutral">عادي</Chip>) },
  ];

  return (
    <DataTable
      id="customers"
      caption="العملاء"
      rows={rows}
      rowKey={(r) => r.id}
      rowLabel={(r) => r.name?.trim() || r.phone}
      rowHref={(r) => `/customers/${r.id}`}
      rowTone={(r) => (r.blocked ? "muted" : null)}
      columns={columns}
      empty={
        searching ? (
          <EmptyState icon="search" title="ما لقينا عميلاً بهذا البحث" compact>
            جرّب جزءاً من الجوال (آخر 4 أرقام تكفي) أو الاسم، أو رمز الطلب مثل TD-00042.{" "}
            <Link className="sec-link" href={href("/customers")}>
              امسح البحث
            </Link>
          </EmptyState>
        ) : (
          <EmptyState icon="users" title="ما فيه عملاء بعد" compact>
            كل عميل يدخل الموقع برقم جواله يصير له ملف هنا. للوصول لعميل بسرعة اضغط <kbd className="adm-kbd">/</kbd> واكتب جواله أو رمز طلبه.
          </EmptyState>
        )
      }
    />
  );
}
