"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { holidayDates, nextBookableSlot, type SlotLoad } from "@/components/booking/slots";
import { Icon } from "@/components/ui/Icon";
import type { BookingRulesRow } from "@/data/booking";
import { publicSlotLoad } from "@/lib/actions/requests";
import type { DeadlineSettings } from "@/lib/domain/deadlines";
import { centreStatus, formatRiyadhDayTime, minutesToClock, riyadhDate, riyadhParts, riyadhTime } from "@/lib/domain/working-hours";
import { useNowSeconds } from "@/lib/use-now";

/** مجموعتا الخدمة اللتان يُسأل عن سعتهما: يكفي مكان لواحدة (الحجز يطلب مجموعة الخدمة المختارة) */
const GROUPS = ["alignment", "electrical"] as const;

function clockOf(at: Date): string {
  return minutesToClock(riyadhParts(at).minute);
}

/**
 * «المركز الآن» (برومت v3.0 §4.6.2) أعلى الرئيسية: مفتوح حتى متى، أو مغلق ومتى يفتح، وتحته «أقرب موعد
 * متاح» بلون الحالة الحية. الحالة من الدوام والعطل في الإعدادات بتوقيت الرياض، وأقرب موعد من قواعد الحجز
 * نفسها (الأيام والعطل والنافذة) وبالسعة الفعلية من حمولة المواعيد العامة (أعداد فقط). الصفحة ثابتة
 * فالحساب بعد الترطيب، والبطاقة بارتفاع محجوز قبله (سطران) فلا يقفز ما تحتها.
 */
export function CentreNow({ deadlines, rules, capacity }: { deadlines: DeadlineSettings; rules: BookingRulesRow; capacity: Partial<Record<string, number>> }) {
  const nowSeconds = useNowSeconds();
  const [load, setLoad] = useState<SlotLoad | null>(null);

  useEffect(() => {
    let alive = true;
    void publicSlotLoad().then((result) => {
      if (alive) setLoad(result);
    });
    return () => {
      alive = false;
    };
  }, []);

  // الدقيقة تكفي: الحالة والموعد لا يتغيران بالثانية
  const minute = nowSeconds === null ? null : Math.floor(nowSeconds / 60);
  const view = useMemo(() => {
    if (minute === null) return null;
    const now = new Date(minute * 60_000);
    const status = centreStatus(now, deadlines);
    const slot = nextBookableSlot({
      now,
      rules,
      holidays: holidayDates(deadlines.holidays),
      capacity,
      load,
      specialties: GROUPS,
      match: "any",
    });
    const today = riyadhDate(now);
    const slotText = slot ? (slot.date === today ? `اليوم ${slot.time}` : formatRiyadhDayTime(riyadhTime(slot.date, slot.time), now)) : null;
    const statusText = status.open
      ? `مفتوح الآن حتى ${status.closes_at ? clockOf(status.closes_at) : ""}`
      : status.opens_at
        ? `مغلق الحين، نفتح ${formatRiyadhDayTime(status.opens_at, now)}`
        : "مغلق الحين";
    return { open: status.open, statusText, slotText };
  }, [minute, deadlines, rules, capacity, load]);

  return (
    <section className="page home-block is-on" aria-labelledby="centre-now-title">
      <div className="card centre-now" data-state={view ? (view.open ? "open" : "closed") : "wait"}>
        <span className="tile-ic">
          <Icon name="clock" size={22} strokeWidth={1.75} />
        </span>
        <div className="centre-now-text">
          <h2 id="centre-now-title" className="centre-now-title">
            المركز الآن
          </h2>
          {/* الحالة والموعد سطران محجوزان قبل الحساب */}
          <p className="centre-now-status" aria-live="polite">
            {view ? view.statusText : " "}
          </p>
          <p className="centre-now-slot">
            {view?.slotText ? (
              <>
                أقرب موعد متاح: <b className="t-data">{view.slotText}</b>
              </>
            ) : view ? (
              "ما بقي موعد متاح في فترة الحجز"
            ) : (
              " "
            )}
          </p>
        </div>
        <Link href="/booking" className="btn btn-secondary centre-now-go">
          احجز موعد
          <Icon name="chevronLeft" size={18} strokeWidth={2} />
        </Link>
      </div>
    </section>
  );
}
