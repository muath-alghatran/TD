import Link from "next/link";
import { Shield, Wordmark } from "@/components/brand/Brand";
import { CartLink } from "@/components/cart/CartLink";
import { Icon } from "@/components/ui/Icon";
import { ThemeToggle } from "./ThemeToggle";
import { TopBarHeroWatch } from "./TopBarHeroWatch";
import { UserMenu } from "./UserMenu";

/**
 * الشريط العلوي الثابت على الجوال والآيباد (برومت v2.1 §4): من اليمين سهم الرجوع في الصفحات
 * الداخلية ثم الشعار رابطاً للرئيسية، ومن اليسار أزرار السلة (بعدّادها، برومت v3.0 §4.3) والوضع
 * والحساب. من 1024 يختفي والرأس
 * العلوي SiteHeader مكانه. تضعه كل صفحة خارج PageTransition مثل TabBar، وهو معزول باسمه في
 * انتقال الصفحات فلا يتحرك بينها. بدون JavaScript كله روابط ظاهرة.
 *
 * - back: مسار سهم الرجوع. بدونه لا سهم (التبويبات والرئيسية ولوحة التحكم).
 * - hero: صيغة الرئيسية. فوق صورة الواجهة شفاف بحبة الشعار وزرّيه الغامقين، وحين تصل ورقة
 *   العنوان إلى الشريط يأخذ الشكل الثابت (TopBarHeroWatch يبدّل data-hero من over إلى past).
 * - demo: نسخة عرض ساكنة لدليل التصميم: ليست ثابتة ولا رأساً ولا اسم لها في انتقال الصفحات.
 *
 * مكانه فوق المحتوى يحجزه العنصر `.topbar-space` الذي يخرج بعده مباشرة (لا حشوة على body بـ`:has()`): العنصر
 * يصل مع الشريط قبل main، فلا يُرسم المحتوى خلف الشريط ثم يقفز حين تتأخر القاعدة (القرار 379).
 */
export function TopBar({ back, hero = false, demo }: { back?: string; hero?: boolean; demo?: "fixed" | "over" }) {
  const Root = demo ? "div" : "header";
  const overImage = demo ? demo === "over" : hero;
  return (
    <>
      <Root className={demo ? "topbar is-demo" : "topbar"} data-hero={overImage ? "over" : undefined}>
        <div className="topbar-in">
          <div className="topbar-start">
            {back ? (
              <Link href={back} className="icon-btn topbar-back" aria-label="رجوع">
                <Icon name="chevronRight" size={20} strokeWidth={2} />
              </Link>
            ) : null}
            <Link href="/" className="topbar-logo" aria-label="ترست درايف — الرئيسية">
              <Shield size={28} />
              {/* الكلمتان فوق بعض وظاهرتان للمتصفح معاً (الفرق شفافية)، فتُحمَّلان معاً ولا تومض كلمة ناقصة عند التبديل */}
              <span className="topbar-wm">
                <span className="wm-on-light">
                  <Wordmark tone="dark" height={13} eager={hero} />
                </span>
                <span className="wm-on-dark">
                  <Wordmark tone="light" height={13} eager={hero} />
                </span>
              </span>
            </Link>
          </div>
          <div className="topbar-tools">
            <CartLink />
            <ThemeToggle />
            <UserMenu compact />
          </div>
        </div>
        {hero && !demo ? <TopBarHeroWatch /> : null}
      </Root>
      {/* يحجز مكان الشريط الثابت فوق المحتوى (الشريط فوق صورة الرئيسية ونسخة العرض بلا حجز) */}
      {!hero && !demo ? <div className="topbar-space" aria-hidden="true" /> : null}
    </>
  );
}
