import { Icon } from "@/components/ui/Icon";
import type { SiteRow } from "@/lib/data/site";
import { hoursSentence } from "@/lib/hours";

/** «زرنا في المركز» بعرض الصفحة تحت الواجهة: رابط واحد للخريطة، ومعه الدوام */
export function VisitStrip({ site }: { site: SiteRow }) {
  return (
    <section className="visit-strip" aria-label="زرنا في المركز">
      <a href={site.map_url} target="_blank" rel="noopener noreferrer" className="page visit-in">
        <span className="visit-ic">
          <Icon name="mapPin" size={22} />
        </span>
        <span className="visit-text">
          <span className="visit-say">زرنا في المركز</span>{" "}
          <span className="visit-hours">
            <Icon name="clock" size={14} />
            {hoursSentence(site)}
          </span>
        </span>{" "}
        <span className="visit-go">
          افتح الخريطة
          <Icon name="chevronLeft" size={16} />
        </span>
      </a>
    </section>
  );
}
