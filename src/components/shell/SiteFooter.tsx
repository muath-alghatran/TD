import Link from "next/link";
import { Shield } from "@/components/brand/Brand";
import { CopyButton } from "@/components/ui/CopyButton";
import { Icon } from "@/components/ui/Icon";
import type { SiteRow } from "@/lib/data/site";
import { toArabicDigits } from "@/lib/format";
import { clock12, openDaysLabel } from "@/lib/hours";
import { HELLO_MESSAGE, buildWhatsAppLink } from "@/lib/whatsapp-requests";
import { WireNode } from "@/components/home/WireNode";

const POLICIES = [
  { href: "/privacy", label: "سياسة الخصوصية" },
  { href: "/returns", label: "الاسترجاع والاستبدال" },
  { href: "/warranty", label: "سياسة الضمان" },
];

/**
 * شريط الثقة والفوتر — في كل الصفحات، وفي الرئيسية تحت بطاقة «نؤمن بأن الموثوقية…» مباشرة.
 * شريط الثقة (docs/brief-v1.2.md §4.13): الدرع، و«منشأة سعودية مسجلة رسمياً»، والاسم التجاري،
 * وخانة الرقم الوطني الموحد بزر «نسخ». لا تُكتب «مرخصة» قبل صدور رخصة البلدية، ولا تُعرض شارة
 * توثيق غير موجودة: شارة منصة الأعمال تظهر فقط حين يتوفر رقمها في src/data/site.ts.
 */
export function SiteFooter({ site }: { site: SiteRow }) {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="page">
        {/* آخر سلك الصفحة: رمز الأرضي عند شريط الثقة — يظهر في الرئيسية بالوضع الليلي فقط */}
        <WireNode kind="ground" />
        <section className="card trust" aria-label="بيانات المنشأة">
          <div className="trust-row">
            <Shield size={40} />
            <div className="trust-text">
              <span className="trust-ok">
                <Icon name="circleCheck" size={18} strokeWidth={2} />
                منشأة سعودية مسجلة رسمياً
              </span>{" "}
              <span className="trust-name">{site.legal_name}</span>
              {site.address && <span className="trust-name">{site.address}</span>}
            </div>
          </div>
          <div className="cell trust-num">
            <div className="trust-num-text">
              <span className="trust-num-label">الرقم الوطني الموحد</span>{" "}
              <span className="trust-num-value" translate="no">
                {site.unified_number}
              </span>
            </div>
            <CopyButton value={site.unified_number} what="الرقم الوطني الموحد" />
          </div>
          {site.business_platform_id && (
            <p className="trust-badge">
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
