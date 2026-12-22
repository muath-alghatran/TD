"use client";

import Link from "next/link";
import { Chip } from "@/components/admin/kit/Chip";
import { DataTable, type DataTableColumn } from "@/components/admin/kit/DataTable";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { formatDayTime } from "@/components/admin/kit/time";
import { useAdminHref } from "@/components/admin/shell/AdminHref";
import type { InvoiceListRow } from "@/lib/db/admin/accounting";
import { invoiceNumberText, invoiceTitle, sar } from "./model";

/**
 * قائمة الفواتير بالترقيم المتسلسل (برومت v3.0 §5.8): الرقم والنوع كما صدر، والطلب، والمبلغ، والحالة
 * (صدر لها إشعار دائن، أو رابطها العام أُبطل). الفتح إلى صفحة الطباعة، ومنها الإشعار الدائن وإبطال الرابط.
 * الفاتورة لا تُحذف: تُلغى بإشعار دائن برقم من عدّاد مستقل.
 */
export function InvoicesLedger({ rows, truncated }: { rows: InvoiceListRow[]; truncated: boolean }) {
  const href = useAdminHref();
  const columns: DataTableColumn<InvoiceListRow>[] = [
    {
      key: "number",
      header: "الرقم",
      card: "title",
      numeric: true,
      sortValue: (r) => (r.kind === "credit_note" ? -r.number : r.number),
      cell: (r) => (
        <Link href={href(`/invoices/${r.id}`)} className="t-data" translate="no">
          {invoiceNumberText(r)}
        </Link>
      ),
    },
    { key: "type", header: "النوع", card: "sub", cell: (r) => invoiceTitle(r) },
    { key: "at", header: "التاريخ", sortValue: (r) => r.issued_at, cell: (r) => <span className="t-data">{formatDayTime(r.issued_at)}</span> },
    {
      key: "code",
      header: "الطلب",
      cell: (r) => (
        <Link href={href(`/orders/${encodeURIComponent(r.request_code)}`)} className="t-data" translate="no">
          {r.request_code}
        </Link>
      ),
    },
    { key: "buyer", header: "العميل", cell: (r) => r.buyer_name ?? <span className="acc-dim">—</span> },
    {
      key: "vat",
      header: "الضريبة",
      numeric: true,
      sortValue: (r) => r.vat_amount,
      cell: (r) => <span className="t-data">{r.type === "simplified_tax" ? sar(r.vat_amount) : "—"}</span>,
    },
    { key: "total", header: "الإجمالي", numeric: true, sortValue: (r) => r.total, cell: (r) => <span className="t-data">{sar(r.total)}</span> },
    {
      key: "state",
      header: "الحالة",
      card: "badge",
      cell: (r) => (
        <span className="acc-chips">
          {r.kind === "credit_note" ? <Chip tone="outline">إشعار دائن للفاتورة {r.original_number ?? ""}</Chip> : null}
          {r.credited ? <Chip tone="wait">أُلغيت بإشعار دائن</Chip> : null}
          {r.is_trial ? <Chip tone="dashed">تجربة</Chip> : null}
          {r.token_revoked_at ? <Chip tone="neutral">رابطها أُبطل</Chip> : null}
        </span>
      ),
    },
  ];
  return (
    <DataTable
      id="acc-invoices"
      caption="الفواتير والإشعارات الدائنة"
      rows={rows}
      rowKey={(r) => r.id}
      columns={columns}
      rowHref={(r) => `/invoices/${r.id}`}
      rowLabel={(r) => invoiceNumberText(r)}
      rowTone={(r) => (r.credited ? "muted" : null)}
      filters={[
        {
          key: "kind",
          label: "النوع",
          chips: [
            { key: "invoice", label: "فواتير", test: (r) => r.kind === "invoice" },
            { key: "credit", label: "إشعارات دائنة", test: (r) => r.kind === "credit_note" },
            { key: "credited", label: "ملغاة", test: (r) => r.credited },
          ],
        },
        {
          key: "type",
          label: "الصنف",
          chips: [
            { key: "tax", label: "ضريبية مبسطة", test: (r) => r.type === "simplified_tax" },
            { key: "sales", label: "مبيعات", test: (r) => r.type === "sales" },
          ],
        },
      ]}
      search={{ label: "ابحث في الفواتير", placeholder: "الرقم أو رمز الطلب أو العميل", match: (r, q) => `${invoiceNumberText(r)} ${r.request_code} ${r.buyer_name ?? ""}`.toLowerCase().includes(q) }}
      empty={
        <EmptyState icon="receipt" title="ما صدرت فواتير بهذا المدى">
          الفاتورة تصدر من الطلب بعد تأكيد الدفع، وتظهر هنا برقمها المتسلسل.
        </EmptyState>
      }
      footer={truncated ? <p className="acc-note">المعروض أول 2000 مستند. ضيّق المدى لترى الباقي.</p> : undefined}
    />
  );
}
