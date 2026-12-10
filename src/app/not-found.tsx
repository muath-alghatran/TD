import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";

/** «الصفحة غير موجودة — ترست درايف» (قالب العنوان في layout.tsx) */
export const metadata: Metadata = {
  title: "الصفحة غير موجودة",
  robots: { index: false },
};

export default function NotFound() {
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
