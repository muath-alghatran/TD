import Link from "next/link";
import { Corners } from "@/components/ui/Corners";
import { Icon } from "@/components/ui/Icon";

/**
 * بطاقة الكشفية في «طلباتي» — تفتح النموذج التوضيحي. لاحقاً تصير كشفيات سيارات العميل الحقيقية.
 */
export function CertificateTeaser() {
  return (
    <section className="blueprint cert-teaser" aria-labelledby="cert-teaser-title">
      <Corners />
      <div className="cert-teaser-hd">
        <Icon name="scrollText" size={22} className="cert-teaser-ic" />
        <span className="tag tag-dashed">نموذج</span>
      </div>
      <h2 id="cert-teaser-title" className="cert-teaser-title">
        الكشفية مع كل تسليم
      </h2>
      <p className="cert-teaser-say">
        تقرير فحص الكهرباء بقراءات قبل الشغل وبعده، والقطع المركبة بجودتها، والضمان. يتحقق منها من يشتري سيارتك برمز QR.
      </p>
      <Link href="/certificate/sample" className="btn btn-secondary">
        شوف نموذج الكشفية
        <Icon name="chevronLeft" size={16} />
      </Link>
    </section>
  );
}
