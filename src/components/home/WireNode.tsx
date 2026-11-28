import { Icon } from "@/components/ui/Icon";

/**
 * عقدة على سلك الصفحة (docs/brief-v1.2.md §4.14) — للوضع الليلي في الرئيسية فقط، وزخرفية كلها:
 * bolt صاعقة البداية عند العنوان · dot نقطة كهرمانية · live عقدة الطلب النشط (تنبض والطلب حي)
 * ومعها وصلتها إلى البلوك · ring عقدة قسم · ground رمز الأرضي في آخر السلك.
 * تظهر بالرمز --wire في globals.css، فلا تُرسم في الوضع الفاتح.
 */
export function WireNode({ kind }: { kind: "bolt" | "dot" | "live" | "ring" | "ground" }) {
  return (
    <span className={`wire-node wire-${kind}`} aria-hidden="true">
      {kind === "bolt" && <Icon name="zap" size={12} />}
      {kind === "ground" && (
        <svg width="18" height="16" viewBox="0 0 18 16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <path d="M1 1h16M4 7.5h10M7 14h4" />
        </svg>
      )}
    </span>
  );
}
