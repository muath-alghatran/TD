import type { ReactNode } from "react";
import { AdminIcon, type AdminIconName } from "./AdminIcon";

/**
 * حالة فارغة تقول الخطوة التالية (برومت v3.0 §5.1): مربع أيقونة، وعنوان بما يحدث، وسطر بالخطوة
 * التالية، وأزرار اختيارية. بطاقة .card.empty من نظام التصميم. تعمل في الخادم والعميل.
 *
 *   <EmptyState icon="clipboardList" title="ما وصلت طلبات بعد"
 *     actions={<Link className="btn btn-secondary" href={adminHref("/")}>ارجع لليوم</Link>}>
 *     أول طلب يرسله عميل يظهر هنا خلال ثوانٍ.
 *   </EmptyState>
 *
 * - heading: مستوى العنوان (2 تحت عنوان الصفحة، و3 داخل قسم).
 * - compact: حشوة أقل داخل قسم أو جدول.
 */
export function EmptyState({
  icon = "inbox",
  title,
  children,
  actions,
  heading = 2,
  compact = false,
  className,
}: {
  icon?: AdminIconName;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  heading?: 2 | 3;
  compact?: boolean;
  className?: string;
}) {
  const Heading = heading === 3 ? "h3" : "h2";
  return (
    <div className={`card empty adm-empty${compact ? " is-compact" : ""}${className ? ` ${className}` : ""}`}>
      <span className="tile-ic" aria-hidden="true">
        <AdminIcon name={icon} size={22} strokeWidth={1.75} />
      </span>
      <Heading className="empty-title">{title}</Heading>
      {children ? <div className="adm-empty-body">{children}</div> : null}
      {actions ? <div className="adm-empty-actions">{actions}</div> : null}
    </div>
  );
}
