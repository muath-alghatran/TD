import Link from "next/link";
import { Corners } from "@/components/ui/Corners";
import { Icon, type IconName } from "@/components/ui/Icon";

const SPECIALTIES: { id: string; title: string; say: string; points: string[]; href: string; cta: string; icon: IconName }[] = [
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
    say: "مفتاحين جديدين مع برمجتهن بسعر موحد، والنوع حسب سيارتك: بصمة أو عادي.",
    points: ["تركيب وبرمجة في المركز", "أو توصيل فقط بدون برمجة"],
    href: "/keys",
    cta: "اطلب مفتاحك",
    icon: "key",
  },
];

/** «تخصصاتنا»: بطاقتان، ولكل واحدة زر يفتح خدمتها — عمود واحد على الجوال، وعمودان من الآيباد */
export function Specialties() {
  return (
    <section className="page" aria-labelledby="specialties-title">
      <div className="sec-hd">
        <h2 id="specialties-title" className="sec-title">
          تخصصاتنا
        </h2>
      </div>
      <ul className="spec-cards">
        {SPECIALTIES.map((s) => (
          <li key={s.id} className="blueprint spec-card">
            <Corners />
            <span className="box-ic">
              <Icon name={s.icon} size={22} />
            </span>
            <h3 className="spec-card-title">{s.title}</h3>
            <p className="spec-card-say">{s.say}</p>
            <ul className="spec-card-points">
              {s.points.map((p) => (
                <li key={p}>
                  <Icon name="check" size={15} />
                  {p}
                </li>
              ))}
            </ul>
            <Link href={s.href} className="btn btn-secondary spec-card-cta">
              {s.cta}
              <Icon name="chevronLeft" size={16} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
