import type { DayPoint } from "../reports/model";

/**
 * خط يومي بسيط (SVG بلا مكتبة): الأقدم يمين والأحدث يسار (اتجاه القراءة)، وثلاثة خطوط شبكة بأرقامها،
 * وتواريخ أول الفترة ووسطها وآخرها. معه جدول بالأرقام داخل «عرض الأرقام» لمن لا يرى الرسم، والرسم
 * نفسه `role="img"` بملخص. اللون من `--live` والخطوط من `--line`، فيتبدل مع الوضع الليلي.
 */
export function DayChart({ label, points, format, unit }: { label: string; points: readonly DayPoint[]; format: (value: number) => string; unit: string }) {
  const W = 640;
  const H = 190;
  const padL = 12;
  const padR = 58;
  const padT = 14;
  const padB = 28;
  const total = points.reduce((a, p) => a + p.value, 0);
  const max = Math.max(1, ...points.map((p) => p.value));
  const min = Math.min(0, ...points.map((p) => p.value));
  const span = max - min || 1;
  const n = points.length;
  const x = (i: number) => (n <= 1 ? W / 2 : W - padR - (i / (n - 1)) * (W - padL - padR));
  const y = (v: number) => padT + (1 - (v - min) / span) * (H - padT - padB);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  const area = n > 1 ? `${path} L${x(n - 1).toFixed(1)} ${y(min).toFixed(1)} L${x(0).toFixed(1)} ${y(min).toFixed(1)} Z` : "";
  const ticks = [min, min + span / 2, max];
  const labelAt = (i: number) => points[i]?.date.slice(5) ?? "";
  const peak = points.reduce((best, p) => (p.value > best.value ? p : best), points[0] ?? { date: "", value: 0 });
  return (
    <figure className="adm-day">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: المجموع ${format(total)} ${unit}، الأعلى ${format(peak.value)} ${unit} في ${peak.date}`} className="adm-day-svg" preserveAspectRatio="xMidYMid meet">
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} className="adm-day-grid" />
            <text x={W - padR + 6} y={y(t) + 4} className="adm-day-tick">
              {format(t)}
            </text>
          </g>
        ))}
        {area ? <path d={area} className="adm-day-area" /> : null}
        {n > 0 ? <path d={path} className="adm-day-line" fill="none" /> : null}
        {n > 0 ? <circle cx={x(0)} cy={y(points[0].value)} r={3.5} className="adm-day-dot" /> : null}
        {n > 1 ? <circle cx={x(n - 1)} cy={y(points[n - 1].value)} r={3.5} className="adm-day-dot" /> : null}
        {n > 0 ? (
          <>
            <text x={x(0)} y={H - 8} textAnchor="middle" className="adm-day-tick">
              {labelAt(0)}
            </text>
            {n > 4 ? (
              <text x={x(Math.floor((n - 1) / 2))} y={H - 8} textAnchor="middle" className="adm-day-tick">
                {labelAt(Math.floor((n - 1) / 2))}
              </text>
            ) : null}
            {n > 1 ? (
              <text x={x(n - 1)} y={H - 8} textAnchor="middle" className="adm-day-tick">
                {labelAt(n - 1)}
              </text>
            ) : null}
          </>
        ) : null}
      </svg>
      <details className="adm-ch-numbers">
        <summary>عرض الأرقام</summary>
        <table className="adm-ch-table">
          <caption className="visually-hidden">{label}</caption>
          <thead>
            <tr>
              <th scope="col">اليوم</th>
              <th scope="col">{unit}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.date}>
                <th scope="row">{p.date}</th>
                <td>{format(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
