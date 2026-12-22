import type { ReactNode } from "react";

export interface BarItem {
  key: string;
  label: ReactNode;
  value: number;
  /** النص المعروض بجانب الشريط (افتراضياً الرقم) */
  display?: string;
  tone?: "live" | "ok" | "wait" | "muted";
}

/**
 * شرائح أفقية بسيطة (HTML وCSS بلا مكتبة): كل صف اسم وشريط ورقم، والعرض نسبة من أكبر قيمة. الرقم مكتوب
 * دائماً بجانب الشريط فلا يعتمد المعنى على اللون وحده، والقائمة قارئة الشاشة تقرأ «الاسم: الرقم».
 */
export function BarChart({ label, items, empty = "لا بيانات في هذه الفترة" }: { label: string; items: readonly BarItem[]; empty?: string }) {
  const max = Math.max(0, ...items.map((i) => Math.abs(i.value)));
  if (items.length === 0 || max === 0) return <p className="adm-ch-empty">{empty}</p>;
  return (
    <ul className="adm-bars" aria-label={label}>
      {items.map((item) => {
        const width = Math.max(item.value === 0 ? 0 : 2, Math.round((Math.abs(item.value) / max) * 100));
        return (
          <li key={item.key} className="adm-hbar">
            <span className="adm-hbar-label">{item.label}</span>
            <span className="adm-hbar-track" aria-hidden="true">
              <span className="adm-hbar-fill" data-tone={item.tone ?? "live"} style={{ inlineSize: `${width}%` }} />
            </span>
            <span className="adm-hbar-value">{item.display ?? item.value.toLocaleString("en-US")}</span>
          </li>
        );
      })}
    </ul>
  );
}
