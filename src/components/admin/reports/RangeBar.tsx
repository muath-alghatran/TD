import Link from "next/link";
import { adminHref } from "../shell/surface";
import { RANGE_PRESETS, type ReportRange } from "./model";

/**
 * اختيار فترة التقرير بلا JavaScript: روابط جاهزة (اليوم، 7 أيام …) ونموذج GET بتاريخين. الفترة تُكتب في
 * الرابط (?range= أو ?from=&to=) فتُشارك وتبقى عند التحديث. الفترة الحالية مكتوبة بتواريخها.
 */
export function RangeBar({ path, range }: { path: string; range: ReportRange }) {
  const base = adminHref(path);
  return (
    <div className="adm-rp-range">
      <nav aria-label="فترة التقرير" className="layers adm-tablinks adm-rp-presets">
        {RANGE_PRESETS.map((p) => (
          <Link key={p.key} href={`${base}?range=${p.key}`} className="lay" aria-current={range.key === p.key ? "page" : undefined}>
            {p.label}
          </Link>
        ))}
      </nav>
      <form method="get" action={base} className="adm-rp-custom" aria-label="فترة مخصصة">
        <label className="adm-rp-date">
          <span>من</span>
          <input className="input" type="date" name="from" defaultValue={range.from} dir="ltr" required />
        </label>
        <label className="adm-rp-date">
          <span>إلى</span>
          <input className="input" type="date" name="to" defaultValue={range.to} dir="ltr" required />
        </label>
        <button type="submit" className="btn btn-secondary btn-sm">
          اعرض الفترة
        </button>
      </form>
      <p className="adm-rp-current">
        الفترة: <span dir="ltr">{range.from}</span> إلى <span dir="ltr">{range.to}</span> ({range.days} يوم) بتوقيت الرياض
      </p>
    </div>
  );
}
