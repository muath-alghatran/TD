import Link from "next/link";
import { Children, type ReactNode } from "react";

/** «3,090 ر.س»: المبلغ ثم وحدته. الوحدة بحجم الرقم تنزل سطراً وحدها في البطاقة الضيقة، فتُكتب صغيرة بجانبه */
const WITH_UNIT = /^(.*\S)\s+(ر\.س)$/;

/**
 * عدّاد في «اليوم» وغيرها (برومت v3.0 §5.2): اسم، ورقم كبير بخط الأرقام، وسطر اختياري. مع href تصير
 * البطاقة كلها رابطاً للقائمة المفلترة. live يلوّن الرقم بلون الحالة الحية ويضع نقطتها (ما ينتظر
 * إجراءً الآن)، والباقي هادئ. null = غير متاح بعد («—»). القيمة النصية المنتهية بـ«ر.س» تُكتب رقماً
 * كبيراً ووحدة صغيرة.
 *
 *   <StatGrid label="عدادات اليوم">
 *     <StatCard label="بانتظار الاعتماد" value={3} tone="live" href={adminHref("/orders?stage=requested")} />
 *   </StatGrid>
 */
export function StatCard({
  label,
  value,
  href,
  tone = "default",
  hint,
}: {
  label: string;
  value: number | string | null;
  href?: string;
  tone?: "default" | "live";
  hint?: ReactNode;
}) {
  const shown = value === null ? null : typeof value === "number" ? value.toLocaleString("en-US") : value;
  const money = typeof shown === "string" ? WITH_UNIT.exec(shown) : null;
  const className = `adm-kpi${tone === "live" ? " is-live" : ""}`;
  const body = (
    <>
      <span className="adm-kpi-label">
        {tone === "live" ? <span className="live-dot" aria-hidden="true" /> : null}
        {label}
      </span>
      <span className="adm-kpi-value">
        {money ? (
          <>
            {money[1]} <span className="adm-kpi-unit">{money[2]}</span>
          </>
        ) : (
          (shown ?? (
            <>
              <span aria-hidden="true">—</span>
              <span className="visually-hidden">غير متاح</span>
            </>
          ))
        )}
      </span>
      {hint ? <span className="adm-kpi-hint">{hint}</span> : null}
    </>
  );
  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** شبكة العدادات (قائمة): عمودان على الجوال، وأربعة من الآيباد. كل ابن عنصر في القائمة */
export function StatGrid({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul className="adm-kpis" aria-label={label}>
      {Children.toArray(children).map((child, i) => (
        <li key={i} className="adm-kpi-cell">
          {child}
        </li>
      ))}
    </ul>
  );
}
