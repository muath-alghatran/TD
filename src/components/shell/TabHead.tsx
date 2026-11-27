import type { ReactNode } from "react";

/** رأس صفحات التبويبات: عنوان كبير وسطر تعريف — بلا ملصقات إنجليزية تزيينية */
export function TabHead({ title, children, narrow = true }: { title: string; children?: ReactNode; narrow?: boolean }) {
  return (
    <header className={`page tab-head${narrow ? " narrow" : ""}`}>
      <div className="tab-head-row">
        <h1 className="tab-title">{title}</h1>
      </div>
      {children ? <p className="lead-note">{children}</p> : null}
    </header>
  );
}
