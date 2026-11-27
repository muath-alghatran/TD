import Link from "next/link";
import { Corners } from "@/components/ui/Corners";
import { Icon, type IconName } from "@/components/ui/Icon";

const SERVICES: { href: string; name: string; hint: string; icon: IconName }[] = [
  { href: "/parts", name: "قطع الكهرباء", hint: "قطع الكهرباء والمكيف لأشهر السيارات", icon: "zap" },
  { href: "/booking", name: "حجز موعد", hint: "اختر اليوم والوقت من التقويم", icon: "calendarCheck" },
  { href: "/keys", name: "متجر المفاتيح", hint: "مفتاحين مع البرمجة بسعر موحد", icon: "key" },
  { href: "/tow", name: "طلب سطحة", hint: "مجانية عند موافقتك على السعر", icon: "truck" },
  { href: "/garage", name: "كراجي", hint: "سياراتك المحفوظة", icon: "warehouse" },
  { href: "/support", name: "الدعم", hint: "واتساب واتصال مباشر", icon: "headset" },
];

/** «ماذا تحتاج اليوم؟» — ست خدمات بلا ترقيم: عمودان على الجوال، وثلاثة على الآيباد والكمبيوتر */
export function ServicesBoard() {
  return (
    <section className="page" aria-labelledby="services-title">
      <div className="sec-hd">
        <h2 id="services-title" className="sec-title">
          ماذا تحتاج اليوم؟
        </h2>
      </div>
      <nav className="blueprint" style={{ marginTop: 12 }} aria-labelledby="services-title">
        <Corners />
        <ul className="svc-board">
          {SERVICES.map((svc) => (
            <li key={svc.href}>
              <Link href={svc.href} className="svc-cell">
                <span className="svc-cell-top">
                  <Icon name={svc.icon} size={24} />
                </span>
                <span>
                  <span className="svc-name" style={{ display: "block" }}>
                    {svc.name}
                  </span>{" "}
                  <span className="svc-hint" style={{ display: "block" }}>
                    {svc.hint}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}
