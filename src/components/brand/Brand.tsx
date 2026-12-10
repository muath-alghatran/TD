import Image from "next/image";

/** درع TD — الشعار المرسوم فيه الطريق. أبعاده الأصلية 257×288. */
export function Shield({ size = 30, className, alt = "" }: { size?: number; className?: string; alt?: string }) {
  return (
    <Image
      src="/brand/td-shield.png"
      alt={alt}
      width={size}
      height={Math.round((size * 288) / 257)}
      className={className}
    />
  );
}

/**
 * كلمة «TRUST DRIVE». النسخة الفاتحة للحقول الفولاذية والداكنة للخلفية الفاتحة.
 * الأبعاد الأصلية: الداكنة 1005×134، والفاتحة 502×76.
 */
const WORDMARKS = {
  light: { src: "/brand/td-wordmark-light.png", w: 502, h: 76 },
  dark: { src: "/brand/td-wordmark.png", w: 1005, h: 134 },
} as const;

/** eager: تُحمَّل مع الصفحة ولو كانت مخفية الآن — الشريط العلوي يبدّل بين النسختين بلا وميض */
export function Wordmark({
  tone,
  height = 13,
  className,
  eager = false,
}: {
  tone: "light" | "dark";
  height?: number;
  className?: string;
  eager?: boolean;
}) {
  const mark = WORDMARKS[tone];
  return (
    <Image
      src={mark.src}
      alt="Trust Drive"
      width={Math.round((height * mark.w) / mark.h)}
      height={height}
      className={className}
      loading={eager ? "eager" : undefined}
    />
  );
}

/**
 * توقيع العلامة (docs/brief-v2.1.md §5): الدرع، ثم خط رأسي رفيع بارتفاع العمود، ثم عمود من سطرين
 * محاذيين لليمين: كلمة TRUST DRIVE (صورة الشعار الرسمية الفاتحة) فوق، والاسم العربي تحت. يوضع على
 * حقل غامق (.steel) في الوضعين. الصورتان تُحمَّلان بمقاسهما الأكبر مرة واحدة (96 و24)، والمقاس
 * المعروض من رموز CSS على ‎.brand-sig (72 و18 على الجوال، و96 و24 من 1024)، وسمتا العرض والارتفاع
 * تحفظان النسبة فلا يتحرك شيء عند التحميل.
 *   heading — الاسم العربي هو h1 الصفحة (في «عن TD»)، وبدونه فقرة.
 *   size    — يثبّت المقاس الصغير أو الكبير مهما كان عرض الشاشة (لدليل التصميم).
 *   enter   — حركة الدخول مرة واحدة عند فتح الصفحة (‎.sig-in في globals.css).
 */
export function BrandSignature({
  title,
  heading = false,
  size,
  enter = false,
}: {
  title: string;
  heading?: boolean;
  size?: "sm" | "lg";
  enter?: boolean;
}) {
  const Title = heading ? "h1" : "p";
  const cls = ["brand-sig", size ? `is-${size}` : "", enter ? "sig-in" : ""].filter(Boolean).join(" ");
  return (
    <div className={cls}>
      <Shield size={96} className="brand-sig-shield" />
      <div className="brand-sig-text">
        <span className="brand-sig-rule" aria-hidden="true" />
        <div className="brand-sig-col">
          <Wordmark tone="light" height={24} className="brand-sig-word" />
          <Title className="brand-sig-title">{title}</Title>
        </div>
      </div>
    </div>
  );
}
