import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";

/** لا تكرر محطات «من طلبك إلى التسليم» ولا الأسئلة: وعود العمل نفسه */
const PROMISES: { icon: IconName; text: string; href?: string; linkText?: string }[] = [
  { icon: "check", text: "لا نبدأ إلا بموافقتك" },
  { icon: "badgeCheck", text: "جودتان واضحتان: وكالة أو درجة أولى" },
  { icon: "scrollText", text: "ضمان مكتوب يشمل القطعة والتركيب معاً", href: "/certificate/sample", linkText: "نموذج وثيقة الصيانة" },
  { icon: "camera", text: "صور الشغل توصلك من الورشة على واتساب" },
  { icon: "truck", text: CENTER.towPolicy },
];

/** وعودنا على الطريق: بطاقات في شبكة تلتف — عمودان على الجوال، وثلاثة على الآيباد، وخمسة على الكمبيوتر */
export function PromisesRail() {
  return (
    <section className="page home-sec" aria-labelledby="promises-title">
      <h2 id="promises-title" className="sec-title">
        وعودنا على الطريق
      </h2>
      <ul className="promise-grid" data-reveal="grid">
        {PROMISES.map((p) => (
          <li key={p.text} className="card promise-card">
            <span className="tile-ic">
              <Icon name={p.icon} size={22} strokeWidth={1.75} />
            </span>
            <div>
              {p.text}
              {p.href && (
                <>
                  {" "}
                  <Link href={p.href} className="promise-link">
                    {p.linkText}
                  </Link>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
