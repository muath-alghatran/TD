import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/shell/TopBar";
import { ViewportLab } from "@/components/styleguide/ViewportLab";
import { pageMetadata } from "@/lib/seo";
import "./viewport.css";

/** أداة فحص لخلل الشريط السفلي على الآيفون (docs/brief-v2.1.md §3) — لا تُفهرس */
export const metadata: Metadata = pageMetadata({
  title: "فحص نافذة العرض",
  description: "صفحة فحص للشريط الثابت أسفل الشاشة على الآيفون في موقع ترست درايف، أداة تطوير داخلية.",
  noindex: true,
});

/**
 * صفحة الفحص: تُفتح على الآيفون الذي يطلع فيه الشريط السفلي في نص الشاشة. فيها خانة كتابة، وشريط
 * تجريبي ثابت أسفل الشاشة، وقراءات النافذة المرئية حية، وأربع طرق علاج تُجرَّب واحدة واحدة على
 * الشريط التجريبي وحده، وزر ينسخ القراءات. بدون JavaScript يبقى الشريط بوضعه المعتاد.
 */
export default function ViewportLabPage() {
  return (
    <>
      <TopBar back="/styleguide" />
      <main id="main" className="vvlab">
        <h1 className="vvlab-title">فحص نافذة العرض</h1>
        <p className="lead-note">
          صفحة لفحص خلل واحد: الشريط السفلي يطلع في نص الشاشة على الآيفون بعد نزول لوحة المفاتيح. جرّب الطرق تحت واحدة واحدة،
          وأرسل لنا القراءات مع رقم إصدار iOS.
        </p>
        <ol className="vvlab-steps">
          <li>اختر طريقة العلاج.</li>
          <li>اضغط خانة الكتابة، ثم أنزل لوحة المفاتيح.</li>
          <li>مرّر الصفحة وشف الشريط التجريبي: مكانه الصحيح ملتصق بأسفل الشاشة.</li>
          <li>اضغط «انسخ القراءات» أو صوّر الشاشة، وأرسلها مع رقم إصدار iOS.</li>
        </ol>
        <ViewportLab />
        <p className="vvlab-back">
          <Link href="/styleguide" className="sec-link">
            دليل التصميم
          </Link>
        </p>
      </main>
    </>
  );
}
