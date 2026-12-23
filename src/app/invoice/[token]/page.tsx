import type { Metadata } from "next";
import Link from "next/link";
import { InvoiceView } from "@/components/invoice/InvoiceView";
import { BackRow } from "@/components/shell/PageHead";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { SITE_URL } from "@/lib/data";
import { toDbError } from "@/lib/db/errors";
import { tokenInvoice } from "@/lib/db/tokens";
import { pageMetadata } from "@/lib/seo";

/** الفاتورة المسحوبة أو الجديدة تظهر فوراً: لا تخزين مؤقت */
export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "الفاتورة",
  description: "فاتورة طلبك من ترست درايف: البنود بجودتها وضمانها، والمجاميع، ورمز QR.",
  noindex: true,
});

/** فاتورة برمزها من دالة القاعدة token_invoice (للزائر): حقول الفاتورة فقط، والجوال مخفي جزئياً وبلا عنوان التسليم */
export default async function InvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let invoice = null;
  try {
    invoice = await tokenInvoice(token);
  } catch (error) {
    console.error("[invoice] تعذّرت قراءة الفاتورة", toDbError(error).code);
  }
  return (
    <>
      <TopBar back="/orders" />
      <PageTransition>
        <BackRow label="الفاتورة" back="/orders" />
        <main id="main" className="screen">
          <div className="page narrow inv-page">
            {invoice ? (
              <InvoiceView invoice={invoice} pageUrl={`${SITE_URL}/invoice/${encodeURIComponent(token)}`} />
            ) : (
              <section className="card empty" aria-labelledby="inv-missing">
                <span className="tile-ic">
                  <Icon name="receipt" size={22} strokeWidth={1.75} />
                </span>
                <h1 id="inv-missing" className="empty-title">
                  الفاتورة غير موجودة
                </h1>
                <p>ما وجدنا فاتورة بهذا الرمز. افتحها من الرابط كاملاً، أو من «طلباتي».</p>
                <Link href="/orders" className="btn btn-secondary">
                  طلباتي
                </Link>
              </section>
            )}
          </div>
        </main>
      </PageTransition>
    </>
  );
}
