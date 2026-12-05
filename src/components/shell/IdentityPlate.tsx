import { Shield } from "@/components/brand/Brand";
import { CopyButton } from "@/components/ui/CopyButton";
import { Icon } from "@/components/ui/Icon";
import type { SiteRow } from "@/lib/data/site";

/**
 * لوحة تعريف المركز (برومت v2.0، القسم 9): ثلاث خانات فقط — الاسم التجاري، والرقم الوطني الموحد
 * بزر «نسخ»، والمدينة بزر الخريطة. نوع المنشأة لا يظهر في أي مكان. تُستعمل في الفوتر (كل
 * الصفحات) وفي صفحة الهوية. لا تُكتب «مرخصة» قبل صدور رخصة البلدية، وشارة منصة الأعمال تظهر
 * فقط حين يتوفر رقمها في src/data/site.ts.
 */
export function IdentityPlate({ site, id, as: Heading = "h2" }: { site: SiteRow; id: string; as?: "h2" | "h3" }) {
  return (
    <section className="card id-plate" aria-labelledby={id}>
      <div className="id-plate-head">
        <Shield size={36} />
        <Heading id={id} className="id-plate-title">
          لوحة تعريف المركز
        </Heading>
      </div>
      <ul className="id-plate-cells">
        <li className="cell id-cell">
          <div className="id-cell-text">
            <span className="id-label">الاسم التجاري</span> <span className="id-value">{site.legal_name}</span>
          </div>
        </li>
        <li className="cell id-cell">
          <div className="id-cell-text">
            <span className="id-label">الرقم الوطني الموحد</span>{" "}
            <span className="id-value id-num" translate="no">
              {site.unified_number}
            </span>
          </div>
          <CopyButton value={site.unified_number} what="الرقم الوطني الموحد" />
        </li>
        <li className="cell id-cell">
          <div className="id-cell-text">
            <span className="id-label">الموقع</span> <span className="id-value">{site.city}</span>
          </div>
          <a className="copy-btn" href={site.map_url} target="_blank" rel="noopener noreferrer">
            <Icon name="mapPin" size={18} strokeWidth={1.75} />
            الخريطة
            <span className="sr-only"> (تفتح في نافذة جديدة)</span>
          </a>
        </li>
      </ul>
      {site.business_platform_id && (
        <p className="trust-badge">
          <Icon name="shield" size={17} />
          موثّقة في منصة الأعمال برقم <span className="t-data">{site.business_platform_id}</span>
        </p>
      )}
    </section>
  );
}
