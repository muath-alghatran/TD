import Image from "next/image";
import Link from "next/link";
import { Shield, Wordmark } from "@/components/brand/Brand";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { UserMenu } from "@/components/shell/UserMenu";
import { Icon } from "@/components/ui/Icon";
import { CENTER, FACADE_FOCUS, FACADE_PHOTO } from "@/lib/center-info";

/**
 * الواجهة: صورة المركز بألوانها الحقيقية، وتدرج غامق خفيف أسفلها يحمل العنوان والتخصص.
 * على الجوال والآيباد يحمل أعلاها الشعار والوضع والدخول؛ على الكمبيوتر ينقلها الرأس العلوي.
 */
export function HomeHero() {
  return (
    <section className="hero steel" aria-label={CENTER.nameAr}>
      <div className="hero-media">
        <Image
          src={FACADE_PHOTO}
          alt="واجهة مركز ترست درايف في حائل"
          fill
          sizes="100vw"
          loading="eager"
          fetchPriority="high"
          style={{ objectFit: "cover", objectPosition: FACADE_FOCUS }}
        />
      </div>
      <div className="hero-shade" />

      <div className="hero-top">
        <div className="page hero-top-in">
          <Shield size={30} alt="TD" />
          <Wordmark tone="light" height={13} />
          <span style={{ marginInlineStart: "auto" }} />
          <ThemeToggle className="icon-btn on-photo" />
          <UserMenu compact />
        </div>
      </div>

      <div className="hero-body">
        <div className="page">
          <h1 className="hero-title">{CENTER.headline}</h1>
          <p className="hero-sub">{CENTER.specialty}</p>
          <Link href="/about" className="sec-link hero-about">
            هوية ترست درايف
            <Icon name="chevronLeft" size={15} />
          </Link>
        </div>
      </div>
    </section>
  );
}
