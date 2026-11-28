import Image from "next/image";
import Link from "next/link";
import { Shield, Wordmark } from "@/components/brand/Brand";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { UserMenu } from "@/components/shell/UserMenu";
import { Icon } from "@/components/ui/Icon";
import { CENTER, FACADE_FOCUS_HOME, FACADE_PHOTO } from "@/lib/center-info";
import { WireNode } from "./WireNode";

/**
 * الواجهة (docs/brief-v1.2.md §4.4): صورة المركز بألوانها الحقيقية، وتحتها «ورقة» بلون الصفحة
 * تطلع فوق الصورة وتحمل العنوان والتخصص. على الجوال والآيباد يحمل أعلى الصورة الشعار وزرّي
 * الوضع والحساب؛ على الكمبيوتر ينقلها الرأس العلوي، والصورة بعرض الحاوية.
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

        <div className="hero-top">
          <div className="page hero-top-in">
            <Link href="/" className="hero-logo" aria-label="ترست درايف — الرئيسية">
              <Shield size={28} />
              <Wordmark tone="light" height={13} />
            </Link>
            <div className="hero-tools">
              <ThemeToggle className="icon-btn" />
              <UserMenu compact />
            </div>
          </div>
        </div>
      </div>

      <div className="hero-sheet">
        <div className="page hero-sheet-in">
          <WireNode kind="bolt" />
          <h1 className="hero-title">{CENTER.headline}</h1>
          <p className="hero-sub">{CENTER.specialty}</p>
          <Link href="/about" className="sec-link hero-about">
            هوية ترست درايف
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </Link>
        </div>
      </div>
    </section>
  );
}
