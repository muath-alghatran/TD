import type { ReactNode } from "react";
import { formatDayTime } from "./time";

export interface TimelineEvent {
  id: string;
  /** ISO */
  at: string;
  /** الحدث بصيغة فعل: «اعتمد الطلب»، «أكّد الدفع كاش برقم المرجع R-1» */
  title: ReactNode;
  /** الفاعل: الموظف أو العميل، وnull للنظام */
  actor?: { name: string; role?: string | null } | null;
  detail?: ReactNode;
  /** live للحدث الحالي، وmuted لحدث جانبي (فتح رسالة) */
  tone?: "default" | "live" | "muted";
}

/**
 * السجل الزمني بالفاعل (برومت v3.0 §5.3: «سجل زمني لكل حدث بفاعله»): قائمة مرتبة، لكل حدث فعله
 * وفاعله ووقته بتوقيت الرياض (time مع dateTime). يعمل في الخادم.
 *
 *   <Timeline events={events} />                 الأحدث أولاً
 *   <Timeline events={events} order="oldest" />   بترتيب وقوعها
 */
export function Timeline({
  events,
  order = "newest",
  label = "السجل الزمني",
  empty = "ما فيه أحداث بعد.",
}: {
  events: readonly TimelineEvent[];
  order?: "newest" | "oldest";
  label?: string;
  empty?: string;
}) {
  if (events.length === 0) return <p className="hint adm-tl-empty">{empty}</p>;
  const sorted = [...events].sort((a, b) => (order === "newest" ? Date.parse(b.at) - Date.parse(a.at) : Date.parse(a.at) - Date.parse(b.at)));
  return (
    <ol className="adm-tl" aria-label={label}>
      {sorted.map((event) => (
        <li key={event.id} className={`adm-tl-item is-${event.tone ?? "default"}`}>
          <span className="adm-tl-dot" aria-hidden="true" />
          <div className="adm-tl-body">
            <p className="adm-tl-title">{event.title}</p>
            <p className="adm-tl-meta">
              <span>
                {event.actor ? event.actor.name : "النظام"}
                {event.actor?.role ? ` (${event.actor.role})` : ""}
              </span>
              {"، "}
              <time dateTime={event.at}>{formatDayTime(event.at)}</time>
            </p>
            {event.detail ? <div className="adm-tl-detail">{event.detail}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
