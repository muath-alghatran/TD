import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { appSurface } from "@/lib/db/driver";

/** «الصفحة غير موجودة — ترست درايف» (قالب العنوان في layout.tsx) */
export const metadata: Metadata = {
  title: "الصفحة غير موجودة",
  robots: { index: false },
};

/**
 * 404 الموقع. ثابتة عمداً: هذه الصفحة تدخل في شجرة كل صفحة (حد «غير موجودة» في الـlayout الجذر)، فأي قراءة
 * وقت الطلب هنا (connection أو cookies) تجعل كل صفحات الموقع ديناميكية. لذلك يُقرأ السطح وقت البناء فقط:
 * مشروع اللوحة في Vercel يبني بـAPP_SURFACE=admin فتخرج بلا شريط الموقع ولا روابطه. ومسارات اللوحة غير
 * الموجودة وصفحات العميل على سطح اللوحة لها 404 اللوحة (src/app/admin/not-found.tsx) وقت الطلب.
 */
export default function NotFound() {
  const admin = appSurface() === "admin";
  return (
    <>
      {!admin && <TopBar />}
      <main id="main" className="stage">
        <div className="card empty not-found">
          <span className="tile-ic">
            <Icon name="search" size={22} strokeWidth={1.75} />
          </span>
          <p className="not-found-code">404</p>
          <h1 className="not-found-title">هذه الصفحة غير موجودة</h1>
          {admin ? (
            <p>الرابط غير صحيح.</p>
          ) : (
            <>
              <p className="not-found-sub">ربما تغيّر الرابط</p>
              <p>تحقق من الرابط، أو ابدأ من الصفحة الرئيسية.</p>
            </>
          )}
          <Link className="btn btn-primary btn-lg" href="/">
            {admin ? "ارجع للوحة التحكم" : "الرجوع إلى الرئيسية"}
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </Link>
        </div>
      </main>
    </>
  );
}
