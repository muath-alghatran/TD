import type { GradeOption, PriceHistoryEntry } from "@/lib/db/admin/prices";
import { Timeline, type TimelineEvent } from "../kit/Timeline";
import { HISTORY_FIELD_LABELS, HISTORY_SOURCE_LABELS, historyValueText } from "./format";

/** سجل تغييرات بند (price_history): القديم والجديد والفاعل والوقت والمصدر، بالأحدث أولاً */
export function PriceHistoryList({ history, grades }: { history: readonly PriceHistoryEntry[]; grades: readonly GradeOption[] }) {
  const gradeName = (key: string | null) => (key ? (grades.find((g) => g.key === key)?.name ?? key) : null);
  const events: TimelineEvent[] = history.map((h) => ({
    id: String(h.id),
    at: h.at,
    title: `${HISTORY_FIELD_LABELS[h.field]}: ${historyValueText(h.field, h.old_value)} ← ${historyValueText(h.field, h.new_value)}`,
    actor: h.actor_name ? { name: h.actor_name, role: h.actor_role } : null,
    detail: [gradeName(h.grade), h.generation_name ?? "السعر العام", HISTORY_SOURCE_LABELS[h.source]].filter(Boolean).join(" · "),
  }));
  return <Timeline events={events} order="newest" label="سجل تغييرات السعر" empty="ما تغيّر شيء بعد على هذا البند." />;
}
