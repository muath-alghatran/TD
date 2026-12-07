import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

/**
 * بطاقة وثيقة الصيانة في «طلباتي» — تفتح النموذج التوضيحي. وثيقة كل طلب مسلَّم من صفحة الطلب نفسه
 * («وثيقة الصيانة») ومن كراجي تحت السيارة.
 */
export function CertificateTeaser() {
  return (
    <section className="card cert-teaser" aria-labelledby="cert-teaser-title">
      <div className="cert-teaser-hd">
        <Icon name="scrollText" size={22} className="cert-teaser-ic" />
        <span className="tag tag-dashed">نموذج</span>
      </div>
      <h2 id="cert-teaser-title" className="cert-teaser-title">
        وثيقة الصيانة مع كل تسليم
      </h2>
      <p className="cert-teaser-say">
        الخدمات المنفذة، والقطع المركبة بجودتها، والكشفية بقراءات قبل الشغل وبعده، والضمان. يتحقق منها من يشتري سيارتك برمز QR.
      </p>
      <Link href="/certificate/sample" className="btn btn-secondary">
        شوف نموذج الوثيقة
        <Icon name="chevronLeft" size={16} />
      </Link>
    </section>
  );
}
