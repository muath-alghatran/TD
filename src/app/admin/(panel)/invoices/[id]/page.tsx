import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceActions } from "@/components/admin/accounting/InvoiceActions";
import { invoiceNumberText, invoiceTitle } from "@/components/admin/accounting/model";
import { AdminIcon } from "@/components/admin/kit/AdminIcon";
import { Chip } from "@/components/admin/kit/Chip";
import { adminHref } from "@/components/admin/shell/surface";
import { InvoiceView } from "@/components/invoice/InvoiceView";
import { SITE_URL } from "@/lib/data";
import { loadInvoice } from "@/lib/db/admin/accounting";
import { requireStaff } from "@/lib/db/session";
import type { TokenInvoice } from "@/lib/db/types";

export const metadata: Metadata = { title: "طباعة الفاتورة" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * صفحة طباعة الفاتورة (/admin/invoices/<id>، برومت v3.0 §5.8): للقائد ولمن يملك confirm_payment أو approve أو
 * reports. تستعمل مكوّن فاتورة موقع العميل نفسه (A4 وإيصال 80 مم بـ@page من نافذة الطباعة، وAirPrint في
 * الآيباد، ورمز QR يفتح الصفحة العامة، والجوال مخفي جزئياً)، وفوقه إجراءات الموظف.
 */
export default async function InvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { db, staff } = await requireStaff();
  const perms = staff.permissions;
  if (staff.role !== "leader" && !perms.includes("confirm_payment") && !perms.includes("approve") && !perms.includes("reports")) notFound();
  const detail = await loadInvoice(db, id);
  if (!detail) notFound();
  const { invoice } = detail;
  const credited = detail.credited_by !== null;
  const view: TokenInvoice = {
    id: invoice.id,
    number: Number(invoice.number),
    kind: invoice.kind,
    type: invoice.type,
    is_trial: invoice.is_trial,
    issued_at: invoice.issued_at,
    lines: invoice.lines,
    subtotal: invoice.subtotal,
    vat_amount: invoice.vat_amount,
    total: invoice.total,
    // عنوان المركز من الإعدادات إن لم يُحفظ وقت الإصدار: فارغ حتى يعبّيه المالك
    seller: { ...invoice.seller, address: invoice.seller.address ?? detail.center_address },
    buyer: invoice.buyer,
    qr_payload: invoice.qr_payload,
    request_code: detail.request_code,
    original_number: detail.original ? detail.original.number : null,
    credited,
  };
  const pageUrl = `${SITE_URL}/invoice/${encodeURIComponent(invoice.token)}`;
  return (
    <div className="acc-print">
      <div className="acc-print-top">
        <Link href={adminHref("/reports/invoices")} className="adm-back">
          <AdminIcon name="chevronRight" size={18} strokeWidth={2} />
          الفواتير
        </Link>
        <p className="acc-print-meta">
          {invoiceTitle(invoice)} <span className="t-data">{invoiceNumberText(invoice)}</span> للطلب{" "}
          <Link href={adminHref(`/orders/${encodeURIComponent(detail.request_code)}`)} className="t-data" translate="no">
            {detail.request_code}
          </Link>
          {credited ? <Chip tone="wait">أُلغيت بإشعار دائن {detail.credited_by?.number}</Chip> : null}
          {invoice.token_revoked_at ? <Chip tone="neutral">رابطها العام أُبطل وأُعيد إصداره</Chip> : null}
        </p>
      </div>
      <InvoiceActions
        invoice={{ ...view, id: invoice.id }}
        invoiceId={invoice.id}
        pageUrl={pageUrl}
        canCredit={perms.includes("refund")}
        canRevoke={perms.includes("confirm_payment") || perms.includes("approve")}
        credited={credited}
      />
      <InvoiceView invoice={view} pageUrl={pageUrl} />
    </div>
  );
}
