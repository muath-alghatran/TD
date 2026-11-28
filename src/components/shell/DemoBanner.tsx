import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

/**
 * شريط «عرض تجريبي» — على كل ما هو تجريبي: الدخول بالكود، ولوحة التحكم، وتأكيد الدفع،
 * وحالات الطلبات. البيانات على نفس الجهاز فقط (src/lib/demo/).
 *
 * - الافتراضي: ملاحظة بزوايا داخل عمود الصفحة.
 * - sticky: شريط ثابت بعرض الصفحة (لوحة التحكم).
 * - bare: الملاحظة وحدها بلا حاوية، لتوضع داخل عمود أو نافذة.
 * - code: صيغة الدخول بسطرين — «عرض تجريبي — كود التحقق 0000» ثم «البيانات على هذا الجهاز فقط».
 */
export function DemoBanner({
  children,
  sticky = false,
  bare = false,
  code,
}: {
  children?: ReactNode;
  sticky?: boolean;
  bare?: boolean;
  code?: string;
}) {
  const note = (
    <div className="demo-note" role="note">
      <Icon name="info" size={18} strokeWidth={1.75} />
      {code ? (
        <span className="demo-note-text">
          <span>
            <b>عرض تجريبي</b> — كود التحقق{" "}
            <b className="demo-code" translate="no">
              {code}
            </b>
          </span>{" "}
          <span>البيانات على هذا الجهاز فقط</span>
        </span>
      ) : (
        <span>
          <b>عرض تجريبي</b> — البيانات على هذا الجهاز فقط{children ? <>. {children}</> : null}
        </span>
      )}
    </div>
  );

  if (bare) return note;
  if (sticky) return <div className="demo-bar">{note}</div>;
  return <div className="page narrow demo-wrap">{note}</div>;
}
