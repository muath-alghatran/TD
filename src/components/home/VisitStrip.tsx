import { Fragment } from "react";
import { Icon } from "@/components/ui/Icon";
import type { SiteRow } from "@/lib/data/site";
import { openDaysLabel, periodRange } from "@/lib/hours";
import { WireNode } from "./WireNode";

/**
 * «زرنا في المركز» (§4.5): بطاقة بعرض المحتوى، وكلها رابط واحد للخريطة — مربع الأيقونة والعنوان
 * وأيام الدوام و«افتح الخريطة»، وتحتها خانتان متساويتان للفترتين من src/data/site.ts.
 */
export function VisitStrip({ site }: { site: SiteRow }) {
  return (
    <section className="page home-block is-on" aria-label="زرنا في المركز">
      <WireNode kind="dot" />
      <a href={site.map_url} target="_blank" rel="noopener noreferrer" className="card visit">
        <span className="visit-row">
          <span className="tile-ic">
            <Icon name="mapPin" size={22} strokeWidth={1.75} />
          </span>
          <span className="visit-text">
            <span className="visit-say">زرنا في المركز</span>{" "}
            <span className="visit-days">{openDaysLabel(site.closed_weekdays)}</span>
          </span>{" "}
          <span className="visit-go">
            افتح الخريطة
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </span>
        </span>{" "}
        <span className="visit-hours">
          {site.opening_periods.map((period) => (
            <Fragment key={period.key}>
              <span className="cell visit-period">
                <span className="sr-only">{period.name}: </span>
                {periodRange(period)}
              </span>{" "}
            </Fragment>
          ))}
        </span>
      </a>
    </section>
  );
}
