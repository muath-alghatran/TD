import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import type { SiteRow } from "@/lib/data/site";
import { riyadhDate } from "@/lib/domain/working-hours";
import { clock12, openDaysLabel } from "@/lib/hours";
import { HELLO_MESSAGE, buildWhatsAppLink } from "@/lib/whatsapp-requests";
import { WireNode } from "@/components/home/WireNode";
import { ChromeGate } from "./ChromeGate";
import { IdentityPlate } from "./IdentityPlate";

const POLICIES = [
  { href: "/privacy", label: "سياسة الخصوصية" },
  { href: "/returns", label: "الاسترجاع والاستبدال" },
  { href: "/warranty", label: "سياسة الضمان" },
  { href: "/shipping-policy", label: "سياسة الشحن" },
];

/**
 * لوحة التعريف والفوتر — في كل الصفحات (عدا /about التي تعرض اللوحة في محتواها)، وفي الرئيسية
 * تحت بطاقة «نؤمن بأن الموثوقية…» مباشرة.
 * لوحة التعريف (docs/brief-v2.0.md §9) بثلاث خانات: الاسم التجاري، والرقم الوطني الموحد بزر
 * «نسخ»، وحائل بزر الخريطة — في IdentityPlate.
 *
 * بعده في المستند `.page-fill`: فراغ الشاشة الأطول من الصفحة، ويُعرض قبل الفوتر (order في globals.css). مكانه
 * بعد الفوتر مقصود: لا يتوزع الفراغ إلا بعد اكتمال وصول الفوتر، فلا يتحرك فوتر ناقص (القرار 379).
 */
export function SiteFooter({ site }: { site: SiteRow }) {
  // سنة المركز لا سنة الخادم (UTC): تختلفان في أول ثلاث ساعات من السنة
  const year = riyadhDate(new Date()).slice(0, 4);
  return (
    <>
      <footer className="site-footer">
        <div className="page">
          {/* آخر سلك الصفحة: رمز الأرضي عند لوحة التعريف — يظهر في الرئيسية بالوضع الليلي فقط */}
          <WireNode kind="ground" />
          {/* صفحة الهوية تعرض اللوحة في محتواها، فلا تتكرر تحتها */}
          <ChromeGate also={["/about"]}>
            <IdentityPlate site={site} id="foot-identity" />
          </ChromeGate>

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
                    {/* آخر الصفحة ونادرة الزيارة: بلا جلب مسبق، فلا تزاحم صورة الواجهة (v2.1 §8أ) */}
                    <Link href={p.href} prefetch={false}>
                      <Icon name="fileText" size={16} />
                      {p.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <p className="foot-copy">
            © {year} {site.legal_name}
          </p>
        </div>
      </footer>
      <div className="page-fill" aria-hidden="true" />
    </>
  );
}
