import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { warrantyItemStatus, type CertificateData } from "@/lib/certificate-schema";
import { formatFullDate, monthsWord } from "@/lib/format";
import { Num, VehicleFacts } from "./VehicleFacts";

/** حالات الوثيقة في الجدول */
export type CertificateStatus = "valid" | "superseded" | "revoked";
const STATUS_TEXT: Record<CertificateStatus, string> = {
  valid: "وثيقة صحيحة",
  superseded: "مُستبدلة بإصدار أحدث",
  revoked: "ملغاة",
};

/**
 * ما يراه المشتري حين يمسح رمز QR: الوثيقة صحيحة (أو مستبدلة أو ملغاة)، وبيانات السيارة، والقطع
 * المركبة بجودتها، وصورتا قبل وبعد للكشفية إن رُفعتا (برومت v3.0 §5.3: رابطهما من مسار الوثيقة نفسها فلا
 * يُكشف ملف غيرهما)، وحالة الضمان اليوم إجمالاً ولكل بند. بلا جداول القراءات، ورقم الجوال مموّه دائماً. الحالة بلون الحبر لا بالأخضر: اللون المشبع للحالة الحية والتوفر فقط.
 */
export function VerifyView({ data, status, today }: { data: CertificateData; status: CertificateStatus; today: string }) {
  const overall = data.warranty?.status ?? null;
  return (
    <>
      {data.sample && (
        <p className="cert-banner verify-banner" role="note">
          <b>نموذج.</b> هذه الوثيقة ببيانات مثال، وتوضّح ما يراه المشتري حين يمسح رمز وثيقة الصيانة.
        </p>
      )}

      <section className="card verify-status" aria-labelledby="verify-title">
        <span className="tile-ic verify-ic">
          <Icon name={status === "valid" ? "badgeCheck" : "alertTriangle"} size={24} />
        </span>
        <div>
          <h1 id="verify-title" className="verify-title">
            {STATUS_TEXT[status]}
          </h1>
          <p className="verify-sub">
            وثيقة صيانة صادرة من مركز ترست درايف برقم <Num>{data.number}</Num>
          </p>
          <p className="verify-sub">تاريخ الإصدار: {formatFullDate(new Date(data.issuedAt))}</p>
        </div>
      </section>

      <section className="card verify-sec" aria-labelledby="verify-vehicle">
        <h2 id="verify-vehicle" className="verify-h">
          بيانات السيارة
        </h2>
        <VehicleFacts vehicle={data.vehicle} />
      </section>

      {data.photos.some((p) => p.imageUrl) && (
        <section className="card verify-sec" aria-labelledby="verify-photos">
          <h2 id="verify-photos" className="verify-h">
            صور قبل وبعد
          </h2>
          <div className="cert-photos">
            {data.photos.map((photo) => (
              <figure key={photo.key} className="cert-photo">
                {photo.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- مسار الوثيقة يحوّل إلى رابط موقّع قصير من حاوية خاصة
                  <img src={photo.imageUrl} alt={`صورة ${photo.label}`} width={640} height={480} loading="lazy" />
                ) : (
                  <div className="cert-photo-empty">
                    <Icon name="image" size={22} strokeWidth={1.5} />
                    <span>لم تُرفع الصورة</span>
                  </div>
                )}
                <figcaption>{photo.label}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <section className="card verify-sec" aria-labelledby="verify-works">
        <h2 id="verify-works" className="verify-h">
          القطع المركبة
        </h2>
        {data.parts.length > 0 ? (
          <ul className="verify-works">
            {data.parts.map((part) => (
              <li key={part.name}>
                <b>{part.name}</b>
                <span className="verify-parts">{part.grade ? `جودة ${part.grade}` : "بلا درجة جودة"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="verify-none">ما في هذا الطلب قطع مركبة.</p>
        )}
      </section>

      <section className="card verify-sec" aria-labelledby="verify-warranty">
        <div className="verify-warranty-hd">
          <h2 id="verify-warranty" className="verify-h">
            حالة الضمان اليوم
          </h2>
          {overall && <span className="tag tag-outline">{overall}</span>}
        </div>
        {data.warrantyItems.length > 0 ? (
          <ul className="verify-works verify-items">
            {data.warrantyItems.map((w) => {
              // البند بلا مدة محددة بلا حالة: سطره يعرض السطر البديل للمدة فقط
              const itemStatus = warrantyItemStatus(w, today, overall);
              return (
                <li key={w.item}>
                  <b>{w.item}</b>
                  <span className="verify-parts">
                    {w.months === null
                      ? data.warrantyPendingLine
                      : `${monthsWord(w.months)}، ينتهي ${w.endsAt ? formatFullDate(new Date(w.endsAt)) : ""}`}
                  </span>
                  {itemStatus && <span className="verify-item-status">{itemStatus}</span>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="verify-none">ما في هذا الطلب قطع مركبة عليها ضمان.</p>
        )}
        {data.phoneMasked && (
          <p className="verify-phone">
            {data.warrantyItems.length > 0 ? "الضمان مسجّل برقم الجوال" : "الوثيقة مسجّلة برقم الجوال"} <Num>{data.phoneMasked}</Num>، ويظهر منه آخر 3
            أرقام فقط.
          </p>
        )}
      </section>

      <Link href="/booking" className="btn btn-secondary btn-lg btn-block verify-cta">
        <Icon name="calendarCheck" size={20} />
        احجز موعد في المركز
      </Link>
    </>
  );
}

/** رمز لا وثيقة له — يُعرض من الخادم، فيقرؤه الزائر بلا JavaScript */
export function VerifyNotFound() {
  return (
    <section className="card verify-status is-missing" aria-labelledby="verify-title">
      <span className="tile-ic verify-ic">
        <Icon name="alertTriangle" size={24} />
      </span>
      <div>
        <h1 id="verify-title" className="verify-title">
          الوثيقة غير موجودة
        </h1>
        <p className="verify-sub">ما وجدنا وثيقة صيانة بهذا الرمز. امسح رمز QR من الوثيقة نفسها مرة ثانية، أو تأكد من الرابط كاملاً.</p>
        <Link href="/" className="sec-link verify-home">
          الصفحة الرئيسية
          <Icon name="chevronLeft" size={15} />
        </Link>
      </div>
    </section>
  );
}
