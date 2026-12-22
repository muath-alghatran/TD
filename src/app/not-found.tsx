import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { appSurface } from "@/lib/db/driver";

/** «الصفحة غير موجودة — ترست درايف» (قالب العنوان في layout.tsx) */
export const metadata: Metadata = {
  title: "الصفحة غير موجودة",
  robots: { index: false },
};

export default async function NotFound() {
  // يُرسم وقت الطلب لأن السطح (APP_SURFACE) متغير تشغيل لا بناء
  await connection();
  // نطاق اللوحة المستقل: لا شريط الموقع ولا روابطه، وزر الرجوع للوحة
  if (appSurface() === "admin") {
    return (
      <main id="main" className="stage">
        <div className="card empty not-found">
          <span className="tile-ic">
            <Icon name="search" size={22} strokeWidth={1.75} />
          </span>
          <p className="not-found-code">404</p>
          <h1 className="not-found-title">هذه الصفحة غير موجودة</h1>
          <p>الرابط غير صحيح.</p>
          <Link className="btn btn-primary btn-lg" href="/">
            ارجع للوحة التحكم
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </Link>
        </div>
      </main>
    );
  }
  return (
    <>
      <TopBar />
      <main id="main" className="stage">
        <div className="card empty not-found">
          <span className="tile-ic">
            <Icon name="search" size={22} strokeWidth={1.75} />
          </span>
          <p className="not-found-code">404</p>
          <h1 className="not-found-title">هذه الصفحة غير موجودة</h1>
          <p className="not-found-sub">ربما تغيّر الرابط</p>
          <p>تحقق من الرابط، أو ابدأ من الصفحة الرئيسية.</p>
          <Link className="btn btn-primary btn-lg" href="/">
            الرجوع إلى الرئيسية
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </Link>
        </div>
      </main>
    </>
  );
}
