import { Shield, Wordmark } from "@/components/brand/Brand";
import type { CertificateData } from "@/lib/certificate-schema";
import { formatFullDate, toArabicDigits } from "@/lib/format";
import { vehicleLabel } from "@/lib/garage";
import { QrCode } from "./QrCode";

function Example() {
  return <span className="cert-example">مثال</span>;
}

/**
 * قالب الكشفية — تقرير فحص الكهرباء. HTML/CSS واحد للشاشة والـPDF (A4 عمودي): القطع المركبة
 * فوق، وتحتها الكشفية بقراءات قبل وبعد، ثم الضمان ورمز التحقق. بلا اسم العميل ولا جواله،
 * وبلا توقيعات أو أختام مصطنعة. «نموذج توضيحي» يُقرأ مرة واحدة: العلامة المائية رسم CSS
 * مخفي عن قارئ الشاشة.
 */
export function CertificateDocument({ data }: { data: CertificateData }) {
  const { vehicle, warranty } = data;
  return (
    <article className={`cert${data.sample ? " is-sample" : ""}`} aria-label={`كشفية كهرباء رقم ${data.number}`}>
      {data.sample && <div className="cert-watermark" aria-hidden="true" />}

      {data.sample && (
        <p className="cert-banner" role="note">
          <b>هذا نموذج توضيحي.</b> الكشفية الفعلية تصدر لسيارتك مع التسليم في مركز ترست درايف.
        </p>
      )}

      <header className="cert-head">
        <div className="cert-brand">
          <Shield size={46} />
          {/* الكلمة الداكنة على الورق والفاتح، والفاتحة في الوضع الداكن على الشاشة */}
          <span className="cert-wm-light">
            <Wordmark tone="dark" height={13} />
          </span>
          <span className="cert-wm-dark">
            <Wordmark tone="light" height={13} />
          </span>
        </div>
        <div>
          <h1 className="cert-title">كشفية كهرباء</h1>
          <dl className="cert-meta">
            <div>
              <dt>رقم الكشفية</dt>
              <dd className="t-data">{data.number}</dd>
            </div>
            <div>
              <dt>تاريخ الإصدار</dt>
              <dd>{formatFullDate(new Date(data.issuedAt))}</dd>
            </div>
          </dl>
        </div>
      </header>

      <section className="cert-sec" aria-labelledby="cert-vehicle">
        <h2 id="cert-vehicle" className="cert-h">
          السيارة
        </h2>
        <dl className="cert-grid">
          <div>
            <dt>السيارة</dt>
            <dd>{vehicleLabel(vehicle)}</dd>
          </div>
          <div>
            <dt>الجيل</dt>
            <dd className="t-data">{vehicle.generationCode}</dd>
          </div>
          <div>
            <dt>رقم الهيكل</dt>
            <dd>
              <span className="t-data">{vehicle.vin}</span>
              {vehicle.vinIsExample && <Example />}
            </dd>
          </div>
          <div>
            <dt>اللوحة</dt>
            <dd>مخفية</dd>
          </div>
        </dl>
      </section>

      <section className="cert-sec" aria-labelledby="cert-parts">
        <h2 id="cert-parts" className="cert-h">
          القطع المركبة
        </h2>
        <div className="cert-table-wrap">
          <table className="cert-table">
            <thead>
              <tr>
                <th scope="col">القطعة</th>
                <th scope="col">الجودة</th>
                <th scope="col">الكمية</th>
              </tr>
            </thead>
            <tbody>
              {data.parts.map((part) => (
                <tr key={part.name}>
                  <td>{part.name}</td>
                  <td>{part.grade ?? "—"}</td>
                  <td>{toArabicDigits(part.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="cert-sec" aria-labelledby="cert-readings">
        <h2 id="cert-readings" className="cert-h">
          الكشفية
        </h2>
        <p className="cert-note">قراءات فحص الكهرباء بالأجهزة قبل الشغل وبعده.</p>
        <div className="cert-table-wrap">
          <table className="cert-table cert-readings">
            <thead>
              <tr>
                <th scope="col">الفحص</th>
                <th scope="col">
                  قبل{data.sample && <> <span className="cert-example">قيم مثال</span></>}
                </th>
                <th scope="col">
                  بعد{data.sample && <> <span className="cert-example">قيم مثال</span></>}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.readings.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  <td>
                    <span className="cert-val">{r.before}</span>
                  </td>
                  <td>
                    <span className="cert-val">{r.after}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {warranty && (
        <section className="cert-sec" aria-labelledby="cert-warranty">
          <h2 id="cert-warranty" className="cert-h">
            الضمان
          </h2>
          <dl className="cert-grid">
            <div>
              <dt>يشمل</dt>
              <dd>{warranty.covers}</dd>
            </div>
            <div>
              <dt>المدة</dt>
              <dd>{warranty.term}</dd>
            </div>
            <div>
              <dt>الحالة عند الإصدار</dt>
              <dd>
                <span className="tag tag-outline">{warranty.status}</span>
              </dd>
            </div>
          </dl>
        </section>
      )}

      <footer className="cert-foot">
        <QrCode value={data.verifyUrl} size={116} label="رمز QR للتحقق من الكشفية" />
        <div>
          <p>صادرة إلكترونياً من نظام ترست درايف — تحقّق من صحتها عبر الرمز.</p>
          <p className="t-data cert-link">{data.verifyUrl.replace(/^https?:\/\//, "")}</p>
        </div>
      </footer>
    </article>
  );
}
