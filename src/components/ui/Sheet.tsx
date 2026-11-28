import type { ReactNode } from "react";

/** لوح محتوى ببطاقة النظام (.sheet في globals.css) — لصفحات اللوحة القديمة والأخطاء */
export function Sheet({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`sheet ${className ?? ""}`}>{children}</div>;
}
