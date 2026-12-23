/**
 * مقياس نسبة من حد (حد التسجيل الضريبي): شريط ممتلئ بنسبته، وعلامة عند نسبة التنبيه (80%) وعند الحد
 * (100%). لون الشريط للحالة: عادي، تنبيه (كهرماني)، تجاوز. الحالة مكتوبة بالكلمات بجانب الرقم.
 */
export function Meter({ label, ratio, alertAt = 0.8, level, valueText }: { label: string; ratio: number; alertAt?: number; level: "ok" | "alert" | "over"; valueText: string }) {
  const pct = Math.min(100, Math.max(0, ratio * 100));
  return (
    <div className="adm-meter" data-level={level} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-valuetext={valueText}>
      <div className="adm-meter-track" aria-hidden="true">
        <span className="adm-meter-fill" style={{ inlineSize: `${pct}%` }} />
        <span className="adm-meter-mark" style={{ insetInlineStart: `${alertAt * 100}%` }} />
      </div>
      <div className="adm-meter-legend" aria-hidden="true">
        <span>0</span>
        <span style={{ marginInlineStart: `${alertAt * 100 - 6}%` }}>{Math.round(alertAt * 100)}%</span>
        <span className="adm-meter-end">100%</span>
      </div>
    </div>
  );
}
