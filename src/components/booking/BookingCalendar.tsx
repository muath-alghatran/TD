"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { buildWhatsAppLink } from "@/lib/whatsapp-requests";
import type { BookingRulesRow } from "@/lib/data/booking";
import { bookingWindow, dayHasSlots, dayState, monthGrid, sameDay, weekdayHeaders, windowMonths } from "@/lib/calendar";
import { formatDayDate, formatDayNumber } from "@/lib/format";
import { dayKey } from "@/lib/request-format";

/** نص رسالة واتساب الجاهزة لمن يبي موعد اليوم نفسه */
const TODAY_MESSAGE = "السلام عليكم، أبي موعد اليوم إذا فيه مجال — Trust Drive";

const MONTH = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "long", year: "numeric" });

/**
 * تقويم شهري يفتح على الشهر الحالي واليوم مميز، والتنقل بين الشهر الحالي والثلاثة القادمة فقط.
 * الأعمدة من السبت إلى الجمعة وكل أسبوع صف. الجمعة والعطل (من الإعدادات) والماضي وما بعد النافذة
 * معطّلة، ويوم اليوم كذلك لأن الحجز يبدأ من الغد (وتحت التقويم رابط واتساب لموعد اليوم). الأسهم
 * تنقل بين الأيام (شبكة بتركيز متنقل)، وكل يوم يُقرأ بتاريخه الكامل.
 */
const NO_HOLIDAYS: readonly string[] = [];

export function BookingCalendar({
  rules,
  now,
  holidays = NO_HOLIDAYS,
  value,
  onChange,
}: {
  rules: BookingRulesRow;
  /** الوقت الحالي بساعة الحائط في الرياض (riyadhWallClock) */
  now: Date;
  /** أيام العطل «YYYY-MM-DD»: مغلقة مثل الجمعة، والقاعدة ترفض الحجز فيها */
  holidays?: readonly string[];
  /** «2026-12-01» */
  value: string | null;
  onChange: (day: string) => void;
}) {
  const win = bookingWindow(now, rules.window_months);
  const months = windowMonths(win);
  const [index, setIndex] = useState(() => {
    if (!value) return 0;
    const [y, m] = value.split("-").map(Number);
    return Math.max(0, months.findIndex((mm) => mm.year === y && mm.month === m - 1));
  });
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const gridRef = useRef<HTMLTableElement>(null);
  const shown = months[Math.min(index, months.length - 1)];
  const weeks = monthGrid(shown.year, shown.month, rules.week_starts_on);
  const headers = weekdayHeaders(rules.week_starts_on);

  const isHoliday = (d: Date) => holidays.includes(dayKey(d));
  const selectable = (d: Date) => !isHoliday(d) && dayHasSlots(d, rules, win, now);
  const days = weeks.flat().filter((d): d is Date => d !== null);
  // يوم واحد في ترتيب Tab: المختار، أو اليوم، أو أول يوم متاح في الشهر
  const tabDay =
    days.find((d) => focusKey === dayKey(d)) ??
    days.find((d) => value === dayKey(d)) ??
    days.find((d) => sameDay(d, now) && selectable(d)) ??
    days.find(selectable) ??
    days[0];

  function moveFocus(from: Date, delta: number) {
    let next = new Date(from.getFullYear(), from.getMonth(), from.getDate() + delta);
    // داخل الشهر المعروض؛ عند حافته ينتقل للشهر المجاور إن كان في النافذة
    if (next.getMonth() !== shown.month) {
      const target = months.findIndex((m) => m.year === next.getFullYear() && m.month === next.getMonth());
      if (target < 0) return;
      setIndex(target);
    }
    if (next < win.start) next = win.start;
    setFocusKey(dayKey(next));
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${dayKey(next)}"]`)?.focus());
  }

  function onKey(e: KeyboardEvent<HTMLButtonElement>, d: Date) {
    // RTL: السهم الأيمن يرجع يوماً، والأيسر يتقدم يوماً
    const deltas: Record<string, number> = { ArrowRight: -1, ArrowLeft: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in deltas) {
      e.preventDefault();
      moveFocus(d, deltas[e.key]);
    }
  }

  return (
    <div className="cal">
      <div className="cal-hd">
        <button
          type="button"
          className="icon-btn"
          aria-label="الشهر السابق"
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
        >
          <Icon name="chevronRight" size={18} />
        </button>
        <h2 className="cal-month" aria-live="polite">
          {MONTH.format(new Date(shown.year, shown.month, 1))}
        </h2>
        <button
          type="button"
          className="icon-btn"
          aria-label="الشهر التالي"
          disabled={index >= months.length - 1}
          onClick={() => setIndex((i) => Math.min(months.length - 1, i + 1))}
        >
          <Icon name="chevronLeft" size={18} />
        </button>
      </div>

      <table ref={gridRef} className="cal-grid" role="grid" aria-label={`أيام ${MONTH.format(new Date(shown.year, shown.month, 1))}`}>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h.day} scope="col" abbr={h.name} className={rules.closed_weekdays.includes(h.day) ? "is-closed" : undefined}>
                {h.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((d, i) => {
                if (!d) return <td key={i} />;
                const state = dayState(d, rules, win);
                const holiday = state === "open" && isHoliday(d);
                const open = selectable(d);
                const key = dayKey(d);
                const isToday = sameDay(d, now);
                const label = `${formatDayDate(d)}${isToday ? "، اليوم" : ""}${
                  state === "closed"
                    ? "، مغلق"
                    : state === "past"
                      ? "، مضى"
                      : state === "soon"
                        ? "، الحجز يبدأ من الغد"
                        : state === "beyond"
                          ? "، بعد فترة الحجز"
                          : holiday
                            ? "، عطلة"
                            : !open
                            ? "، ما فيه مواعيد متبقية"
                            : ""
                }`;
                return (
                  <td key={i}>
                    <button
                      type="button"
                      data-day={key}
                      className={`cal-day${isToday ? " is-today" : ""}${state === "closed" || holiday ? " is-closed" : ""}`}
                      aria-label={label}
                      aria-pressed={value === key}
                      aria-current={isToday ? "date" : undefined}
                      aria-disabled={!open}
                      tabIndex={tabDay && sameDay(d, tabDay) ? 0 : -1}
                      onClick={() => open && onChange(key)}
                      onKeyDown={(e) => onKey(e, d)}
                      onFocus={() => setFocusKey(key)}
                    >
                      {formatDayNumber(d)}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint cal-note">
        الجمعة إجازة. الحجز متاح لين {formatDayDate(win.end)}، لمدة {rules.window_months} أشهر من اليوم.
      </p>
      {/* الحجز يبدأ من الغد (min_lead_days في src/data/booking.ts): موعد اليوم بالتواصل */}
      {rules.min_lead_days > 0 && (
        <a href={buildWhatsAppLink(TODAY_MESSAGE)} target="_blank" rel="noopener noreferrer" className="sec-link cal-today-link">
          موعد اليوم؟ كلّمنا على واتساب
          <Icon name="chevronLeft" size={18} strokeWidth={2} />
        </a>
      )}
    </div>
  );
}
