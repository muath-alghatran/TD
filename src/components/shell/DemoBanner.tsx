import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { trialBanner } from "@/lib/db/driver";

/**
 * شريط «بيئة تجربة» — في كل بيئة غير الإنتاج (المعاينة والتطوير المحلي)، على الدخول ولوحة التحكم
 * والطلبات والوثائق. وحين تعمل نسخة Vercel بلا Supabase (القاعدة المحلية في ذاكرة كل نسخة): «القاعدة
 * غير مربوطة». في الإنتاج لا شريط. القرار من المتغيرات العامة (NEXT_PUBLIC_*) لأنه يُرسم داخل مكوّنات
 * عميل أيضاً.
 *
 * - الافتراضي: ملاحظة بزوايا داخل عمود الصفحة.
 * - sticky: شريط ثابت بعرض الصفحة (لوحة التحكم).
 * - bare: الملاحظة وحدها بلا حاوية، لتوضع داخل عمود أو نافذة.
 * - code: صيغة الدخول بسطرين — «بيئة تجربة — كود التحقق 123456» ثم «لأرقام التجربة فقط».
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
  const mode = trialBanner({
    vercelEnv: process.env.NEXT_PUBLIC_VERCEL_ENV,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  if (mode === "hidden") return null;
  // غير مربوطة: كل نسخة خادم على Vercel لها قاعدتها وسر جلستها في ذاكرتها، فيخرج العميل من حسابه ويختفي طلبه بين صفحة
  // وأخرى (قياس المعاينة في القرار 383). النص يقول ذلك قبل أن يجرّب القارئ الدخول
  const status = mode === "unlinked" ? "القاعدة غير مربوطة: الدخول والطلبات لا تثبت، والبيانات تُمسح" : "الطلبات والدفع هنا للتجربة فقط";

  const note = (
    <div className="demo-note" role="note" data-trial={mode}>
      <Icon name="info" size={18} strokeWidth={1.75} />
      {code ? (
        <span className="demo-note-text">
          <span>
            <b>بيئة تجربة</b> — كود التحقق{" "}
            <b className="demo-code" translate="no">
              {code}
            </b>
          </span>{" "}
          <span>{mode === "unlinked" ? status : "لأرقام التجربة فقط"}</span>
        </span>
      ) : (
        <span>
          <b>بيئة تجربة</b> — {status}
          {children ? <>. {children}</> : null}
        </span>
      )}
    </div>
  );

  if (bare) return note;
  if (sticky) return <div className="demo-bar">{note}</div>;
  return <div className="page narrow demo-wrap">{note}</div>;
}
