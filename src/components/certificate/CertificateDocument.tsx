import { Shield, Wordmark } from "@/components/brand/Brand";
import { Icon } from "@/components/ui/Icon";
import {
  ALIGNMENT_ANGLE_NAMES,
  WHEEL_NAMES,
  angleInRange,
  formatAngle,
  type AlignmentAngle,
  type AlignmentAngleKey,
  type CertificateData,
  type WheelAlignment,
} from "@/lib/certificate-schema";
import { CENTER } from "@/lib/center-info";
import { formatFullDate, monthsWord } from "@/lib/format";
import { QrCode } from "./QrCode";
import { Example, Num, VehicleFacts } from "./VehicleFacts";
import "./document.css";

const ANGLE_KEYS: readonly AlignmentAngleKey[] = ["camber", "caster", "toe"];

/** قراءة زاوية: القيمة، ومعها «خارج المدى» نصاً ولوناً حين تخرج عن المدى المسموح */
function AngleValue({ value, angle }: { value: number; angle: AlignmentAngle }) {
  if (angleInRange(value, angle)) return <Num>{formatAngle(value)}</Num>;
  return (
    <span className="cert-out">
      <Num>{formatAngle(value)}</Num>
      <span className="cert-flag">خارج المدى</span>
    </span>
  );
}

function WheelTable({ wheel }: { wheel: WheelAlignment }) {
  return (
    <div className="cert-wheel">
      <table className="cert-table cert-angles">
        <caption>العجلة {WHEEL_NAMES[wheel.wheel]}</caption>
        <thead>
          <tr>
            <th scope="col">الزاوية</th>
            <th scope="col">المدى المسموح</th>
            <th scope="col">قبل</th>
            <th scope="col">بعد</th>
          </tr>
        </thead>
        <tbody>
          {ANGLE_KEYS.map((key) => {
            const angle = wheel[key];
            // الكاستر للعجلات الأمامية فقط
            if (!angle) return null;
            return (
              <tr key={key}>
                <th scope="row">{ALIGNMENT_ANGLE_NAMES[key]}</th>
                <td className="cert-range">
                  من <Num>{formatAngle(angle.min)}</Num> إلى <Num>{formatAngle(angle.max)}</Num>
                </td>
                <td>
                  <AngleValue value={angle.before} angle={angle} />
                </td>
                <td>
                  <AngleValue value={angle.after} angle={angle} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function isoDate(iso: string): string {
  return formatFullDate(new Date(iso));
}

/**
 * قالب «وثيقة صيانة السيارة» — HTML/CSS واحد للشاشة والطباعة والـPDF (A4 عمودي): بيانات السيارة،
 * الخدمات المنفذة، القطع المركبة بجودتها، الكشفية بقسميها حسب الطلب (قراءات الكهرباء، وزوايا
 * الميزان لكل عجلة مع المدى المسموح)، خانتا صور قبل وبعد، الضمان لكل بند، ثم رمز التحقق.
 * بلا اسم العميل، ورقم جواله مموّه دائماً، وبلا توقيعات أو أختام مصطنعة. «نموذج» يُقرأ مرة
 * واحدة من اللافتة: العلامة المائية رسم CSS مخفي عن قارئ الشاشة.
 */
export function CertificateDocument({ data }: { data: CertificateData }) {
  const { vehicle, warranty } = data;
  const hasReadings = data.readings.length > 0;
  const hasAlignment = data.alignment.length > 0;
  // ما في الوثيقة من قيم الكشفية، لجملة «نموذج»: القراءات، أو الزوايا، أو الاثنتان، أو لا شيء
  const sampleValues = hasReadings && hasAlignment ? "القراءات والزوايا" : hasReadings ? "القراءات" : hasAlignment ? "الزوايا" : null;
  return (
    <article className={`cert${data.sample ? " is-sample" : ""}`} aria-label={`وثيقة صيانة السيارة رقم ${data.number}`}>
      {data.sample && <div className="cert-watermark" aria-hidden="true" />}

      {data.sample && (
        <p className="cert-banner" role="note">
          <b>نموذج.</b> {sampleValues ? `${sampleValues} في هذه الوثيقة قيم مثال، والوثيقة الفعلية` : "الوثيقة الفعلية"} تصدر لسيارتك مع التسليم في المركز.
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
        <div className="cert-head-main">
          <h1 className="cert-title">وثيقة صيانة السيارة</h1>
          <dl className="cert-meta">
            <div>
              <dt>رقم الوثيقة</dt>
              <dd>
                <Num>{data.number}</Num>
              </dd>
            </div>
            <div>
              <dt>تاريخ الإصدار</dt>
              <dd>{isoDate(data.issuedAt)}</dd>
            </div>
          </dl>
        </div>
      </header>

      <section className="cert-sec" aria-labelledby="cert-vehicle">
        <h2 id="cert-vehicle" className="cert-h">
          بيانات السيارة
        </h2>
        <VehicleFacts vehicle={vehicle} />
      </section>

      <section className="cert-sec" aria-labelledby="cert-services">
        <h2 id="cert-services" className="cert-h">
          الخدمات المنفذة
        </h2>
        <ul className="cert-services">
          {data.services.map((service) => (
            <li key={service}>{service}</li>
          ))}
        </ul>
      </section>

      {data.parts.length > 0 && (
        <section className="cert-sec" aria-labelledby="cert-parts">
          <h2 id="cert-parts" className="cert-h">
            القطع المركبة
          </h2>
          <div className="cert-table-wrap">
            <table className="cert-table cert-parts" aria-labelledby="cert-parts">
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
                    <th scope="row">{part.name}</th>
                    <td>{part.grade ?? <span className="cert-absent">بلا درجة جودة</span>}</td>
                    <td>
                      <Num>{String(part.qty)}</Num>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="cert-sec" aria-labelledby="cert-kashfiya">
        <h2 id="cert-kashfiya" className="cert-h">
          الكشفية
        </h2>
        {/* الكشفية لشغل الكهرباء والميزان. طلب خارجهما (قطعة ميكانيكا عامة) قسمه يبقى ويقول ذلك */}
        {!hasReadings && !hasAlignment && <p className="cert-note">ما في هذا الطلب قراءات: الكشفية تُكتب لشغل الكهرباء والميزان.</p>}

        {hasReadings && (
          <div className="cert-sub">
            <h3 id="cert-electrical" className="cert-h3">
              الكهرباء{data.sample && <Example>قيم مثال</Example>}
            </h3>
            <p className="cert-note">قراءات فحص الكهرباء بالأجهزة قبل الشغل وبعده.</p>
            <div className="cert-table-wrap">
              <table className="cert-table cert-readings" aria-labelledby="cert-electrical">
                <thead>
                  <tr>
                    <th scope="col">الفحص</th>
                    <th scope="col">قبل</th>
                    <th scope="col">بعد</th>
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
          </div>
        )}

        {hasAlignment && (
          <div className="cert-sub">
            <h3 id="cert-alignment" className="cert-h3">
              الميزان{data.sample && <Example>قيم مثال</Example>}
            </h3>
            <p className="cert-note">
              زوايا كل عجلة بالدرجات قبل الضبط وبعده، مع المدى المسموح. القراءة خارج مداها مكتوب جنبها «خارج المدى».
            </p>
            <div className="cert-wheels" role="group" aria-labelledby="cert-alignment">
              {data.alignment.map((wheel) => (
                <WheelTable key={wheel.wheel} wheel={wheel} />
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="cert-sec cert-keep" aria-labelledby="cert-photos">
        <h2 id="cert-photos" className="cert-h">
          صور قبل وبعد
        </h2>
        <div className="cert-photos">
          {data.photos.map((photo) => (
            <figure key={photo.key} className="cert-photo">
              {photo.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- صورة يرفعها المركز من لوحة التحكم بنطاق غير معروف مسبقاً
                <img src={photo.imageUrl} alt={`صورة ${photo.label}`} width={640} height={480} loading="lazy" />
              ) : (
                <div className="cert-photo-empty">
                  <Icon name="image" size={22} strokeWidth={1.5} />
                  <span>تُرفع الصورة من لوحة التحكم</span>
                </div>
              )}
              <figcaption>{photo.label}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="cert-sec cert-keep" aria-labelledby="cert-warranty">
        <h2 id="cert-warranty" className="cert-h">
          الضمان
        </h2>
        {data.warrantyItems.length > 0 ? (
          <div className="cert-table-wrap">
            <table className="cert-table cert-warranty" aria-labelledby="cert-warranty">
              <thead>
                <tr>
                  <th scope="col">البند</th>
                  <th scope="col">المدة</th>
                  <th scope="col">البداية</th>
                  <th scope="col">النهاية</th>
                </tr>
              </thead>
              <tbody>
                {data.warrantyItems.map((w) => (
                  <tr key={w.item}>
                    <th scope="row">{w.item}</th>
                    <td>{w.months === null ? data.warrantyPendingLine : monthsWord(w.months)}</td>
                    <td>{isoDate(w.startsAt)}</td>
                    <td>{w.endsAt ? isoDate(w.endsAt) : <span className="cert-absent">تتحدد مع المدة</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="cert-note">ما في هذا الطلب قطع مركبة عليها ضمان.</p>
        )}
        <dl className="cert-grid cert-warranty-facts">
          {warranty && (
            <div>
              <dt>يشمل</dt>
              <dd>{warranty.covers}</dd>
            </div>
          )}
          {data.phoneMasked && (
            <div>
              <dt>{warranty ? "الضمان مسجّل برقم الجوال" : "الوثيقة مسجّلة برقم الجوال"}</dt>
              <dd>
                <Num>{data.phoneMasked}</Num> <span className="cert-absent">آخر 3 أرقام فقط</span>
              </dd>
            </div>
          )}
          {warranty && (
            <div>
              <dt>حالة الضمان</dt>
              {/* بلا مدة محددة لا تُكتب حالة توحي بمدة: السطر البديل من جدول الضمان مكانها */}
              <dd>{warranty.status ? <span className="tag tag-outline">{warranty.status}</span> : data.warrantyPendingLine}</dd>
            </div>
          )}
        </dl>
      </section>

      <footer className="cert-foot">
        <QrCode value={data.verifyUrl} size={116} label="رمز QR للتحقق من الوثيقة" />
        <div>
          <p>صادرة إلكترونياً من {CENTER.legalName}. امسح الرمز للتحقق من صحتها، أو افتح الرابط:</p>
          <p className="cert-link">
            <Num>{data.verifyUrl.replace(/^https?:\/\//, "")}</Num>
          </p>
        </div>
      </footer>
    </article>
  );
}
