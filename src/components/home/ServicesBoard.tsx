import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";

/** المفاتيح لا تتكرر هنا: مكانها بطاقة «المفاتيح وبرمجتها» في «تخصصاتنا» (docs/brief-v2.0.md §9) */
const SERVICES: { href: string; name: string; hint: string; icon: IconName }[] = [
  { href: "/parts", name: "قطع الغيار", hint: "كل القطع عدا داخل المكينة والقير والبدي", icon: "cog" },
  { href: "/booking", name: "حجز موعد", hint: "ميزان أو كهرباء، واختر اليوم والوقت", icon: "calendarCheck" },
  { href: "/symptoms", name: "وش تحس في سيارتك؟", hint: "اختر العرَض ونقول لك الأقرب", icon: "activity" },
  { href: "/tow", name: "طلب سطحة", hint: CENTER.towPolicy, icon: "truck" },
  { href: "/garage", name: "كراجي", hint: "سياراتك المحفوظة", icon: "warehouse" },
  { href: "/support", name: "الدعم", hint: "واتساب واتصال مباشر", icon: "headset" },
];

/**
 * «ماذا تحتاج اليوم؟» (docs/brief-v1.2.md §4.10) — بلاطات الخدمات بلا ترقيم. نفس الـDOM للوضعين:
 * شبكة بطاقات في الفاتح (عمودان، وثلاثة من الآيباد)، وصفوف في الليلي (عمود، وعمودان على
 * الآيباد، وثلاثة على الكمبيوتر) — والفرق رموز (--svc-cols و--svc-tpl) في بلوك الثيم.
 */
export function ServicesBoard() {
  return (
    <section className="page home-sec is-on" aria-labelledby="services-title">
      <h2 id="services-title" className="sec-title">
        ماذا تحتاج اليوم؟
      </h2>
      <nav aria-labelledby="services-title">
        <ul className="svc-board" data-reveal="grid">
          {SERVICES.map((svc) => (
            <li key={svc.href}>
              <Link href={svc.href} className="card svc-cell">
                <span className="tile-ic svc-ic">
                  <Icon name={svc.icon} size={22} strokeWidth={1.75} />
                </span>
                <span className="svc-text">
                  <span className="svc-name">{svc.name}</span>{" "}
                  <span className="svc-hint">{svc.hint}</span>
                </span>
                {/* سهم مائل في بطاقة الفاتح، ورأس سهم في صف الليلي (--svc-go-diag و--svc-go-chev) */}
                <Icon name="arrowUpLeft" size={18} strokeWidth={2} className="svc-go svc-go-diag" />
                <Icon name="chevronLeft" size={18} strokeWidth={2} className="svc-go svc-go-chev" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}
