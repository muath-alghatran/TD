import Link from "next/link";
import { Corners } from "@/components/ui/Corners";
import { Icon } from "@/components/ui/Icon";
import type { SiteRow } from "@/lib/data/site";
import { toArabicDigits } from "@/lib/format";
import { clock12, openDaysLabel } from "@/lib/hours";
import { HELLO_MESSAGE, buildWhatsAppLink } from "@/lib/whatsapp-requests";

const POLICIES = [
  { href: "/privacy", label: "سياسة الخصوصية" },
  { href: "/returns", label: "الاسترجاع والاستبدال" },
  { href: "/warranty", label: "سياسة الضمان" },
];

/**
 * بيانات المنشأة والفوتر — في كل الصفحات، وفي الرئيسية تحت بطاقة «نؤمن بأن الموثوقية…» مباشرة.
 * لا تُكتب «مرخصة» قبل صدور رخصة البلدية، وشارة منصة الأعمال تظهر حين يتوفر رقمها.
 */
export function SiteFooter({ site }: { site: SiteRow }) {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="page">
        <section className="blueprint estab" aria-labelledby="estab-title">
          <Corners />
          <h2 id="estab-title" className="estab-title">
            <Icon name="building" size={20} />
            بيانات المنشأة
          </h2>
          <dl className="estab-grid">
            <div>
              <dt>الاسم التجاري</dt>
              <dd>{site.legal_name}</dd>
            </div>
            <div>
              <dt>نوع المنشأة</dt>
              <dd>{site.entity_type}</dd>
            </div>
            <div>
              <dt>الرقم الوطني الموحد</dt>
              <dd className="t-data">{site.unified_number}</dd>
            </div>
            <div>
              <dt>المدينة</dt>
              <dd>{site.city}</dd>
            </div>
            {site.address && (
              <div>
                <dt>العنوان</dt>
                <dd>{site.address}</dd>
              </div>
            )}
          </dl>
          <p className="estab-note">
            <Icon name="badgeCheck" size={17} />
            منشأة سعودية مسجلة رسمياً
          </p>
          {site.business_platform_id && (
            <p className="estab-badge">
              <Icon name="shield" size={17} />
              موثّقة في منصة الأعمال برقم <span className="t-data">{site.business_platform_id}</span>
            </p>
          )}
        </section>

        <div className="foot-grid">
          <section aria-labelledby="foot-hours">
            <h2 id="foot-hours" className="foot-h">
              الدوام
            </h2>
            <p>{openDaysLabel(site.closed_weekdays)}</p>
            {site.opening_periods.map((p) => (
              <p key={p.key}>
                {p.name}: {clock12(p.from)} إلى {clock12(p.to)}
              </p>
            ))}
          </section>
          <section aria-labelledby="foot-contact">
            <h2 id="foot-contact" className="foot-h">
              التواصل
            </h2>
            <ul className="foot-links">
              <li>
                <a href={buildWhatsAppLink(HELLO_MESSAGE)} target="_blank" rel="noopener noreferrer">
                  <Icon name="messageCircle" size={16} />
                  واتساب
                </a>
              </li>
              <li>
                <a href={`tel:${site.phone_e164}`}>
                  <Icon name="phone" size={16} />
                  <span className="t-data">{site.phone_display}</span>
                </a>
              </li>
              <li>
                <a href={site.map_url} target="_blank" rel="noopener noreferrer">
                  <Icon name="mapPin" size={16} />
                  الموقع على الخريطة
                </a>
              </li>
            </ul>
          </section>
          <section aria-labelledby="foot-policies">
            <h2 id="foot-policies" className="foot-h">
              السياسات
            </h2>
            <ul className="foot-links">
              {POLICIES.map((p) => (
                <li key={p.href}>
                  <Link href={p.href}>
                    <Icon name="fileText" size={16} />
                    {p.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <p className="foot-copy">
          © {toArabicDigits(year)} {site.legal_name}
        </p>
      </div>
    </footer>
  );
}
