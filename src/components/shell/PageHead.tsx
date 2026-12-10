import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

/** سهم الرجوع بجانب العنوان: يظهر من 1024 فقط، وتحتها السهم في الشريط العلوي TopBar */
function BackLink({ href }: { href: string }) {
  return (
    <Link href={href} className="back-btn" aria-label="رجوع">
      <Icon name="chevronRight" size={20} strokeWidth={2} />
    </Link>
  );
}

/**
 * عنوان الصفحة الداخلية التي لا عنوان لها غيره (الحجز، السطحة، الأعراض، الدعم، تتبع الطلب):
 * h1 بمقاس ‎.tab-title‎ أول محتوى main وعلى عمود محتوى صفحته، ومعه رمزها (رقم الطلب) إن وُجد.
 * من 1024 يسبقه سهم الرجوع، لأن الرأس العلوي SiteHeader بلا سهم.
 *
 * className: «page» أو «page narrow» حين يوضع مباشرة داخل main، وبدونه داخل عمود الصفحة نفسه.
 */
export function PageHead({ title, back = "/", meta, className }: { title: string; back?: string; meta?: ReactNode; className?: string }) {
  return (
    <header className={className ? `page-head ${className}` : "page-head"}>
      <div className="page-head-row">
        <BackLink href={back} />
        <h1 className="tab-title">{title}</h1>
        {meta ? <span className="page-meta">{meta}</span> : null}
      </div>
    </header>
  );
}

/**
 * صف الرجوع على الكمبيوتر (من 1024 فقط) للصفحات التي تحمل عنوانها h1 داخل محتواها: السهم، واسم
 * القسم نصاً عادياً، ورمز الصفحة. تحت 1024 لا يُرسم ولا يُقرأ: السهم هناك في الشريط العلوي.
 */
export function BackRow({ label, back = "/", meta }: { label: string; back?: string; meta?: ReactNode }) {
  return (
    <div className="back-row">
      <div className="back-row-in">
        <BackLink href={back} />
        <div className="back-row-label">{label}</div>
        <div className="back-row-end">{meta ? <span className="page-meta">{meta}</span> : null}</div>
      </div>
    </div>
  );
}
