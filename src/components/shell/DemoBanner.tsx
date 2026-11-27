import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

/**
 * شريط «عرض تجريبي» — على كل ما هو تجريبي: الدخول بالكود، ولوحة التحكم، وتأكيد الدفع،
 * وحالات الطلبات. البيانات على نفس الجهاز فقط (src/lib/demo/).
 */
export function DemoBanner({ children, sticky = false }: { children?: ReactNode; sticky?: boolean }) {
  return (
    <div className={`demo-banner${sticky ? " is-sticky" : ""}`} role="note">
      <div className="demo-banner-in">
        <Icon name="info" size={16} />
        <span>
          <b>عرض تجريبي</b> — البيانات على هذا الجهاز فقط{children ? <>. {children}</> : null}
        </span>
      </div>
    </div>
  );
}
