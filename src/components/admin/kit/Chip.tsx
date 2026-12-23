import type { ReactNode } from "react";
import { AdminIcon, type AdminIconName } from "./AdminIcon";

/**
 * شارة حالة (للعرض) وشريحة فلتر (زر). قاعدة اللون من نظام التصميم: المشبع لمعنيين فقط.
 *   live            ما ينتظر إجراءً الآن (نقطة --live تنبض): «بانتظار الاعتماد»
 *   ok / wait / spec حالة التوفر فقط: «متوفرة»، «يحتاج تأكيد»، «طلب خاص»
 *   neutral / accent / outline / dashed  كل ما عداها (المراحل، النوع، الملغي)
 * النص يحمل الحالة دائماً، واللون مساعد.
 *
 *   <Chip tone="live">بانتظار الاعتماد</Chip>   <Chip tone="outline" icon="truck">توصيل</Chip>
 */
export type ChipTone = "neutral" | "accent" | "outline" | "dashed" | "live" | "ok" | "wait" | "spec";

const TAG_CLASS: Record<"neutral" | "accent" | "outline" | "dashed", string> = {
  neutral: "tag",
  accent: "tag tag-accent",
  outline: "tag tag-outline",
  dashed: "tag tag-dashed",
};

export function Chip({ tone = "neutral", icon, children, className }: { tone?: ChipTone; icon?: AdminIconName; children: ReactNode; className?: string }) {
  const extra = className ? ` ${className}` : "";
  if (tone === "live") {
    return (
      <span className={`live-badge adm-chip${extra}`}>
        <span className="live-dot" aria-hidden="true" />
        {children}
      </span>
    );
  }
  if (tone === "ok" || tone === "wait" || tone === "spec") {
    return (
      <span className={`stat ${tone} adm-chip${extra}`}>
        <i aria-hidden="true" />
        {children}
      </span>
    );
  }
  return (
    <span className={`${TAG_CLASS[tone]} adm-chip${extra}`}>
      {icon ? <AdminIcon name={icon} size={14} strokeWidth={1.75} /> : null}
      {children}
    </span>
  );
}

/**
 * شريحة فلتر: زر بحالة مضغوط (aria-pressed) بشكل .lay، ومعها العدد. تستعملها DataTable، ويمكن
 * استعمالها وحدها داخل مكوّن عميل.
 */
export function FilterChip({
  pressed,
  onClick,
  count,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  count?: number | null;
  children: ReactNode;
}) {
  return (
    <button type="button" className="lay adm-fchip" aria-pressed={pressed} onClick={onClick}>
      {children}
      {count != null ? <span className="adm-count">{count}</span> : null}
    </button>
  );
}
