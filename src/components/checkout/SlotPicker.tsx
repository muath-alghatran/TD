"use client";

import { useState } from "react";
import { BookingCalendar } from "@/components/booking/BookingCalendar";
import { riyadhWallClock } from "@/components/booking/slots";
import { Choice } from "@/components/ui/Choice";
import { periodOpen, periodSlots } from "@/lib/calendar";
import type { BookingRulesRow } from "@/lib/data/booking";
import { clock12, clockParts, periodLabel } from "@/lib/hours";
import { useNow } from "@/lib/local-store";
import { parseDay } from "@/lib/request-format";

/**
 * موعد التركيب في المركز: اليوم من التقويم ثم الفترة ثم الوقت (نفس قواعد الحجز: كل الأيام عدا الجمعة،
 * كل نصف ساعة داخل الفترتين، وآخر موعد 19:30). القاعدة تتحقق من الدوام والعطل عند الإرسال.
 */
export function SlotPicker({
  rules,
  holidays,
  day,
  time,
  onChange,
  error,
}: {
  rules: BookingRulesRow;
  holidays: readonly string[];
  day: string | null;
  time: string | null;
  onChange: (day: string | null, time: string | null) => void;
  error: string | null;
}) {
  const nowMs = useNow();
  const [periodKey, setPeriodKey] = useState<string | null>(null);
  const now = nowMs > 0 ? riyadhWallClock(nowMs) : null;
  const dayDate = day ? parseDay(day) : null;
  const period = rules.periods.find((p) => p.key === periodKey) ?? null;
  const slots = period && dayDate && now ? periodSlots(period, dayDate, now) : [];

  return (
    <div className="co-slot">
      <fieldset className="form-block choice-set">
        <legend className="label">يوم التركيب</legend>
        {now ? (
          <BookingCalendar
            rules={rules}
            now={now}
            holidays={holidays}
            value={day}
            onChange={(next) => {
              if (now && period && !periodOpen(period, parseDay(next), now)) setPeriodKey(null);
              onChange(next, null);
            }}
          />
        ) : (
          <div className="cal cal-skeleton" aria-hidden="true" />
        )}
      </fieldset>
      {dayDate && now && (
        <div className="form-block">
          <Choice<string>
            legend="الفترة"
            name="co-period"
            variant="split"
            value={periodKey}
            onChange={(k) => {
              setPeriodKey(k);
              onChange(day, null);
            }}
            options={rules.periods.map((p) => ({ value: p.key, label: p.name, hint: periodLabel(p), disabled: !periodOpen(p, dayDate, now) }))}
          />
        </div>
      )}
      {period && dayDate && (
        <div className="form-block">
          <Choice<string>
            legend="الوقت"
            name="co-time"
            variant="seg"
            value={time}
            onChange={(t) => onChange(day, t)}
            options={slots.map((s) => {
              const c = clockParts(s.time);
              return {
                value: s.time,
                label: (
                  <>
                    <span className="t-data">{c.time}</span> {c.period}
                  </>
                ),
                disabled: s.past,
              };
            })}
          />
          <p className="hint">آخر موعد {clock12(rules.periods[rules.periods.length - 1].slots.at(-1) ?? "19:30")}.</p>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
