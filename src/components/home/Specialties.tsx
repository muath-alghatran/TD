import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";

const SPECIALTIES: { id: string; title: string; say: string; points: string[]; href: string; cta: string; icon: IconName }[] = [
  {
    id: "alignment",
    title: "ميزان السيارات",
    say: "نضبط زوايا الكفرات بجهاز الكمبيوتر، ونفحص عضلات السيارة ونبدّلها بجودتين: وكالة أو درجة أولى.",
    points: ["ميزان أذرعة بالكمبيوتر", "فحص عضلات السيارة", "تبديل عضلات السيارة", "زوايا الميزان قبل وبعد في الكشفية"],
    href: "/booking?service=alignment",
    cta: "احجز ميزان",
    icon: "crosshair",
  },
  {
    id: "electrical",
    title: "كهرباء السيارات",
    say: "فحص بالأجهزة وقراءة الأعطال، وقطع الكهرباء والمكيف بجودتين: وكالة أو درجة أولى.",
    points: ["فحص كهرباء وكمبيوتر", "البطارية والدينمو والسلف", "الحساسات والأنوار والفيوزات", "كهرباء المكيف وقطعه"],
    href: "/booking?service=electrical-check",
    cta: "احجز فحص كهرباء",
    icon: "zap",
  },
  {
    id: "keys",
    title: "المفاتيح وبرمجتها",
    say: "طقم مفاتيح جديد لسيارتك، والنوع حسب سيارتك: بصمة أو عادي.",
    points: ["الطقم مفتاحان دائماً", "البرمجة في المركز"],
    href: "/keys",
    cta: "اطلب طقم مفاتيح",
    icon: "key",
  },
];

/** «تخصصاتنا»: ثلاث بطاقات، ولكل واحدة زر يفتح خدمتها — عمود واحد على الجوال، وثلاثة من الآيباد */
export function Specialties() {
  return (
    <section className="page home-sec" aria-labelledby="specialties-title">
      <h2 id="specialties-title" className="sec-title">
        تخصصاتنا
      </h2>
      <ul className="spec-cards" data-reveal="grid">
        {SPECIALTIES.map((s) => (
          <li key={s.id} className="card spec-card">
            <span className="tile-ic">
              <Icon name={s.icon} size={22} strokeWidth={1.75} />
            </span>
            <h3 className="spec-card-title">{s.title}</h3>
            <p className="spec-card-say">{s.say}</p>
            <ul className="spec-card-points">
              {s.points.map((p) => (
                <li key={p}>
                  <Icon name="check" size={16} strokeWidth={2} />
                  {p}
                </li>
              ))}
            </ul>
            <Link href={s.href} className="btn btn-secondary spec-card-cta">
              {s.cta}
              <Icon name="chevronLeft" size={18} strokeWidth={2} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
