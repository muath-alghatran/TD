import type { FunnelStep } from "../reports/model";
import { percentOf } from "../reports/model";

/** قمع التحويل: أُرسل ثم اعتُمد ثم دُفع، كل خطوة بعدادها ونسبتها من السابقة ومن المُرسَل */
export function Funnel({ steps }: { steps: readonly FunnelStep[] }) {
  const top = Math.max(1, steps[0]?.count ?? 1);
  return (
    <ol className="adm-funnel" aria-label="قمع التحويل">
      {steps.map((s, i) => (
        <li key={s.key} className="adm-funnel-step">
          <span className="adm-funnel-name">{s.label}</span>
          <span className="adm-funnel-track" aria-hidden="true">
            <span className="adm-funnel-fill" style={{ inlineSize: `${Math.max(s.count === 0 ? 0 : 3, (s.count / top) * 100)}%` }} data-step={i} />
          </span>
          <span className="adm-funnel-count">{s.count.toLocaleString("en-US")}</span>
          <span className="adm-funnel-pct">{i === 0 ? "كل الطلبات" : `${percentOf(s.fromPrevious)} من السابقة · ${percentOf(s.fromSubmitted)} من المُرسَل`}</span>
        </li>
      ))}
    </ol>
  );
}
