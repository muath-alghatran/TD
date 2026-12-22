import { QrCode } from "@/components/certificate/QrCode";
import { Icon } from "@/components/ui/Icon";
import type { TokenInvoice } from "@/lib/db/types";
import { monthsWord } from "@/lib/format";
import { formatSar } from "@/lib/money";
import { PrintButtons } from "./PrintButtons";

/** نوع الفاتورة كما صدرت: لا يتغير بعد الإصدار */
export function invoiceTitle(invoice: Pick<TokenInvoice, "kind" | "type">): string {
  if (invoice.kind === "credit_note") return "إشعار دائن";
  return invoice.type === "simplified_tax" ? "فاتورة ضريبية مبسطة" : "فاتورة مبيعات";
}

/** «2026-12-22 15:30» بتوقيت الرياض، بأرقام لاتينية */
function issuedText(iso: string): { date: string; time: string } {
  const at = new Date(new Date(iso).getTime() + 3 * 3_600_000);
  const text = at.toISOString();
  return { date: text.slice(0, 10), time: text.slice(11, 16) };
}

/**
 * الفاتورة برمزها (برومت v3.0 §4.5): البائع (الاسم والرقم الوطني الموحد، ورقم الضريبة في المبسطة فقط)،
 * والمشتري بجواله مخفياً جزئياً وبلا عنوان التسليم، والبنود بجودتها وضمانها، والمجاميع، وQR يفتح هذه
 * الصفحة (وفي المبسطة رمز هيئة الزكاة). للطباعة 80 مم وA4 (CSS الطباعة في globals.css).
 */
export function InvoiceView({ invoice, pageUrl }: { invoice: TokenInvoice; pageUrl: string }) {
  const issued = issuedText(invoice.issued_at);
  const qrValue = invoice.type === "simplified_tax" && invoice.qr_payload ? invoice.qr_payload : pageUrl;
  const showVat = invoice.type === "simplified_tax" || invoice.vat_amount > 0;
  return (
    <div className="inv-wrap">
      <article className="inv inv-a4" aria-labelledby="inv-title">
        {invoice.is_trial && (
          <p className="inv-trial" role="note">
            <b>تجربة.</b> هذه الفاتورة من بيئة تجربة وليست فاتورة حقيقية.
          </p>
        )}
        <header className="inv-head">
          <div>
            <h1 id="inv-title" className="inv-title">
              {invoiceTitle(invoice)}
            </h1>
            <p className="inv-sub">
              رقم <span className="t-data" translate="no">{invoice.number}</span>، الطلب <span className="t-data" translate="no">{invoice.request_code}</span>
            </p>
            {invoice.kind === "credit_note" && invoice.original_number !== null && (
              <p className="inv-sub">
                للفاتورة رقم <span className="t-data">{invoice.original_number}</span>
              </p>
            )}
            {invoice.credited && <p className="inv-sub inv-credited">صدر لهذه الفاتورة إشعار دائن</p>}
          </div>
          <p className="inv-when">
            <span className="t-data">{issued.date}</span> <span className="t-data">{issued.time}</span>
          </p>
        </header>

        <section className="inv-parties" aria-label="البائع والمشتري">
          <div>
            <h2 className="inv-h">البائع</h2>
            <p className="inv-line">{invoice.seller.name}</p>
            <p className="inv-line">
              الرقم الوطني الموحد <span className="t-data" translate="no">{invoice.seller.unified_number}</span>
            </p>
            {invoice.seller.vat_number && (
              <p className="inv-line">
                الرقم الضريبي <span className="t-data" translate="no">{invoice.seller.vat_number}</span>
              </p>
            )}
            {invoice.seller.address && <p className="inv-line">{invoice.seller.address}</p>}
          </div>
          <div>
            <h2 className="inv-h">المشتري</h2>
            {invoice.buyer.name && <p className="inv-line">{invoice.buyer.name}</p>}
            {invoice.buyer.phone && (
              <p className="inv-line">
                الجوال <span className="t-data" translate="no" dir="ltr">{invoice.buyer.phone}</span>
              </p>
            )}
          </div>
        </section>

        <table className="inv-table">
          <caption className="sr-only">بنود الفاتورة</caption>
          <thead>
            <tr>
              <th scope="col">البند</th>
              <th scope="col">الكمية</th>
              <th scope="col">السعر</th>
              <th scope="col">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((line, i) => (
              <tr key={`${line.request_item_id ?? line.label}-${i}`}>
                <td>
                  <b>{line.label}</b>
                  {line.grade_name && <span className="inv-note">جودة {line.grade_name}</span>}
                  {line.brand && <span className="inv-note">{line.brand}</span>}
                  {line.part_number && (
                    <span className="inv-note t-data" translate="no">
                      {line.part_number}
                    </span>
                  )}
                  {line.warranty_months ? <span className="inv-note">ضمان {monthsWord(line.warranty_months)}</span> : null}
                </td>
                <td className="t-data">{line.quantity}</td>
                <td className="t-data">{formatSar(line.unit_price)}</td>
                <td className="t-data">{formatSar(line.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="inv-totals">
          {showVat && (
            <div>
              <dt>المجموع قبل الضريبة</dt>
              <dd>
                <span className="t-data">{formatSar(invoice.subtotal)}</span> ر.س
              </dd>
            </div>
          )}
          {showVat && (
            <div>
              <dt>ضريبة القيمة المضافة</dt>
              <dd>
                <span className="t-data">{formatSar(invoice.vat_amount)}</span> ر.س
              </dd>
            </div>
          )}
          <div className="inv-grand">
            <dt>الإجمالي</dt>
            <dd>
              <span className="t-data">{formatSar(invoice.total)}</span> ر.س
            </dd>
          </div>
        </dl>

        <footer className="inv-foot">
          <QrCode value={qrValue} size={112} label={invoice.type === "simplified_tax" && invoice.qr_payload ? "رمز الفاتورة لهيئة الزكاة" : "رمز QR يفتح صفحة الفاتورة"} />
          <p className="inv-foot-say">
            {invoice.type === "simplified_tax" && invoice.qr_payload ? "رمز QR للفاتورة الضريبية المبسطة." : "امسح الرمز تفتح هذه الفاتورة."} الجوال مخفي جزئياً، وعنوان التسليم ما يظهر في الفاتورة.
          </p>
        </footer>
      </article>
      <PrintButtons />
      <p className="inv-hint">
        <Icon name="info" size={16} /> «اطبع A4» و«اطبع إيصال 80 مم» يفتحان نافذة الطباعة، ومنها تختار «حفظ بتنسيق PDF» إن حبيت.
      </p>
    </div>
  );
}
