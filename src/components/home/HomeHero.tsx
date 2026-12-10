import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { CENTER, FACADE_FOCUS_HOME, FACADE_PHOTO } from "@/lib/center-info";
import { WireNode } from "./WireNode";

/**
 * الواجهة (docs/brief-v1.2.md §4.4): صورة المركز بألوانها الحقيقية، وتحتها «ورقة» بلون الصفحة
 * تطلع فوق الصورة وتحمل العنوان والتخصص وزرّي أول شاشة: «احجز موعد» و«اطلب قطعة»
 * (docs/brief-v2.0.md §9). على الجوال والآيباد الصورة من أعلى الشاشة تحت الشريط العلوي الشفاف
 * (TopBar بصيغة hero، وحدّ تحوّله حافة ‎.hero-sheet‎)؛ على الكمبيوتر الصورة بعرض الحاوية تحت
 * الرأس العلوي.
 */
export function HomeHero() {
  return (
    <section className="hero" aria-label={CENTER.nameAr}>
      <div className="hero-frame">
        <div className="hero-media">
          <Image
            src={FACADE_PHOTO}
            alt="واجهة مركز ترست درايف في حائل"
            fill
            sizes="(max-width: 1023px) 100vw, 1200px"
            loading="eager"
            fetchPriority="high"
            style={{ objectFit: "cover", objectPosition: FACADE_FOCUS_HOME }}
          />
          {/* الليلي: الصورة تتدرّج من فوق ومن تحت إلى لون الصفحة (--hero-fade) */}
          <span className="hero-fade hero-fade-top" aria-hidden="true" />
          <span className="hero-fade hero-fade-bottom" aria-hidden="true" />
        </div>
      </div>

      <div className="hero-sheet">
        <div className="page hero-sheet-in">
          <WireNode kind="bolt" />
          <h1 className="hero-title">{CENTER.headline}</h1>
          <p className="hero-sub">{CENTER.specialty}</p>
          <div className="hero-cta">
            <Link href="/booking" className="btn btn-primary btn-lg">
              <Icon name="calendarCheck" size={20} />
              احجز موعد
            </Link>
            <Link href="/parts" className="btn btn-secondary btn-lg">
              <Icon name="cog" size={20} />
              اطلب قطعة
            </Link>
          </div>
          <Link href="/about" className="sec-link hero-about">
            هوية ترست درايف
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </Link>
        </div>
      </div>
    </section>
  );
}
