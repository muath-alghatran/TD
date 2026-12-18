import Link from "next/link";
import type { ReactNode } from "react";
import { AdminIcon } from "./AdminIcon";

/**
 * عنوان صفحة القسم: h1 الصفحة الوحيد، وسطر يشرحها، وأزرار الصفحة في طرف الصف، وسطر إضافي اختياري.
 * back رابط رجوع نصي فوق العنوان (صفحة داخل قسم). يعمل في الخادم.
 *
 *   <PageHeader title="الطلبات" description="كل الطلبات في قائمة واحدة"
 *     actions={<Link className="btn btn-primary" href={adminHref("/orders/new")}>أضف طلباً من الكاونتر</Link>} />
 */
export function PageHeader({
  title,
  description,
  actions,
  meta,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="adm-ph">
      {back ? (
        <Link href={back.href} className="adm-back">
          <AdminIcon name="chevronRight" size={18} strokeWidth={2} />
          {back.label}
        </Link>
      ) : null}
      <div className="adm-ph-row">
        <div className="adm-ph-text">
          <h1 className="adm-ph-title">{title}</h1>
          {description ? <p className="adm-ph-desc">{description}</p> : null}
        </div>
        {actions ? <div className="adm-ph-actions">{actions}</div> : null}
      </div>
      {meta ? <div className="adm-ph-meta">{meta}</div> : null}
    </header>
  );
}
