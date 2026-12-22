import type { CSSProperties, ReactNode } from "react";

/**
 * هياكل التحميل (برومت v3.0 §5.1): أشرطة بلون خفيف من --fg تحجز مكان المحتوى فلا يقفز حين يصل.
 * تنبض بالشفافية فقط، وبلا حركة مع تقليل الحركة. زخرفية (aria-hidden)، والإعلان من LoadingState.
 *
 *   <LoadingState label="جارٍ تحميل الطلبات…"><SkeletonRows rows={6} cols={5} /></LoadingState>
 */
export function Skeleton({
  width = "100%",
  height = 14,
  shape = "text",
  className,
}: {
  width?: CSSProperties["width"];
  height?: CSSProperties["height"];
  shape?: "text" | "block" | "circle";
  className?: string;
}) {
  return <span className={`adm-skel is-${shape}${className ? ` ${className}` : ""}`} style={{ width, height }} aria-hidden="true" />;
}

/** أسطر نص، والأخير أقصر */
export function SkeletonText({ lines = 3 }: { lines?: number }) {
  return (
    <span className="adm-skel-text" aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} width={i === lines - 1 && lines > 1 ? "62%" : "100%"} />
      ))}
    </span>
  );
}

/** صفوف جدول (أو بطاقات على الجوال) بعدد الأعمدة */
export function SkeletonRows({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="adm-skel-rows" aria-hidden="true">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="adm-skel-row">
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton key={c} width={c === 0 ? "70%" : `${45 + ((r + c) % 3) * 15}%`} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** يعلن التحميل لقارئ الشاشة (role=status) ويرسم الهيكل تحته */
export function LoadingState({ label = "جارٍ التحميل…", children }: { label?: string; children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" className="adm-loading">
      <span className="visually-hidden">{label}</span>
      {children}
    </div>
  );
}
