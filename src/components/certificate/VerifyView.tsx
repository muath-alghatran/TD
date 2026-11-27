import Link from "next/link";
import { Corners } from "@/components/ui/Corners";
import { Icon } from "@/components/ui/Icon";
import type { CertificateData } from "@/lib/certificate-schema";
import { formatFullDate } from "@/lib/format";
import { vehicleLabel } from "@/lib/garage";

/** حالات الكشفية — النموذج «سارية» دائماً */
export type CertificateStatus = "valid" | "superseded" | "revoked";
const STATUS_TEXT: Record<CertificateStatus, string> = {
  valid: "كشفية سارية",
  superseded: "مُستبدلة بإصدار أحدث",
  revoked: "ملغاة",
};

/**
 * ما يراه المشتري حين يمسح رمز QR — ملخص الكشفية: القطع المركبة، والضمان، ثم «احجز فحص كهرباء».
 * والحالة بالفولاذي لا بالأخضر.
 */
export function VerifyView({ data, status }: { data: CertificateData; status: CertificateStatus }) {
  return (
    <>
      {data.sample && (
        <p className="cert-banner verify-banner" role="note">
          <b>نموذج.</b> هذه صفحة توضيحية لما يراه المشتري حين يمسح رمز الكشفية، ولا تخص سيارة عميل حقيقية.
        </p>
      )}

      <section className="blueprint verify-status" aria-labelledby="verify-title">
        <Corners />
        <Icon name="badgeCheck" size={30} className="verify-ic" />
        <div>
          <h1 id="verify-title" className="verify-title">
            {STATUS_TEXT[status]}
          </h1>
          <p className="verify-sub">
            صادرة من ترست درايف برقم <span className="t-data">{data.number}</span>
          </p>
          <p className="verify-sub">تاريخ الإصدار: {formatFullDate(new Date(data.issuedAt))}</p>
        </div>
      </section>

      <section className="verify-sec" aria-labelledby="verify-vehicle">
        <h2 id="verify-vehicle" className="sec-title">
          السيارة
        </h2>
        <p className="verify-car">
          {vehicleLabel(data.vehicle)}، الجيل <span className="t-data">{data.vehicle.generationCode}</span>
        </p>
        <p className="hint">
          رقم الهيكل: <span className="t-data">{data.vehicle.vin}</span>
          {data.vehicle.vinIsExample && " (مثال)"}
        </p>
      </section>

      <section className="verify-sec" aria-labelledby="verify-works">
        <h2 id="verify-works" className="sec-title">
          القطع المركبة
        </h2>
        <ul className="verify-works">
          {data.parts.map((part) => (
            <li key={part.name}>
              <b>{part.name}</b>
              {part.grade && <span className="verify-parts"> بجودة {part.grade}</span>}
            </li>
          ))}
        </ul>
      </section>

      {data.warranty && (
        <section className="verify-sec" aria-labelledby="verify-warranty">
          <h2 id="verify-warranty" className="sec-title">
            الضمان الآن
          </h2>
          <p className="verify-car">
            يشمل {data.warranty.covers}، ومدته {data.warranty.term}.
          </p>
          <span className="tag tag-outline" style={{ marginTop: 8 }}>
            {data.warranty.status}
          </span>
        </section>
      )}

      <Link href="/booking?service=electrical-check" className="btn btn-primary btn-lg btn-block blueprint" style={{ marginTop: 28 }}>
        <Corners />
        <Icon name="calendarCheck" size={20} />
        احجز فحص كهرباء
      </Link>
    </>
  );
}
