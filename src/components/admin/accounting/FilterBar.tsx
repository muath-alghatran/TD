import type { ReactNode } from "react";
import { Field } from "@/components/admin/kit/Field";

/**
 * شريط فلاتر تقارير المحاسبة: نموذج GET على الرابط نفسه (يعمل بلا JavaScript، والفلاتر تُحفظ في الرابط
 * فتُشارك وتُصدَّر كما هي). من/إلى يوم بتوقيت الرياض، وما يزيد من حقول تُمرَّر children.
 */
export function FilterBar({ from, to, children, submitLabel = "اعرض" }: { from: string; to: string; children?: ReactNode; submitLabel?: string }) {
  return (
    <form method="get" className="card acc-filters" aria-label="فلاتر التقرير">
      <Field label="من يوم">
        {(p) => <input {...p} name="from" type="date" lang="en" dir="ltr" className="input" defaultValue={from} max={to} required />}
      </Field>
      <Field label="إلى يوم">
        {(p) => <input {...p} name="to" type="date" lang="en" dir="ltr" className="input" defaultValue={to} min={from} required />}
      </Field>
      {children}
      <div className="acc-filters-go">
        <button type="submit" className="btn btn-primary">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
