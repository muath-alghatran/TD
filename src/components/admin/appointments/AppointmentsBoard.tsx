"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { AppointmentsData } from "@/lib/db/admin/appointments";
import { orderPath } from "@/lib/admin/orders/views";
import { formatRiyadhDay } from "@/lib/domain/working-hours";
import { Chip, FilterChip } from "../kit/Chip";
import { EmptyState } from "../kit/EmptyState";
import { useAdminHref } from "../shell/AdminHref";
import { SERVICE_GROUPS, SERVICE_GROUP_LABELS, type ServiceGroup, type TodaySlot } from "../today/types";
import { RescheduleDialog } from "./RescheduleDialog";

/** مراحل يُؤجَّل فيها الموعد المعتمد (order_reschedule) */
const RESCHEDULABLE = ["confirmed", "paid", "prep", "install", "ready"];

type GroupFilter = "all" | ServiceGroup;

function capacityOf(data: AppointmentsData, group: ServiceGroup): number | null {
  return group === "other" ? null : data.capacity[group];
}

function SlotLine({ slot, canApprove, onReschedule }: { slot: TodaySlot; canApprove: boolean; onReschedule: (slot: TodaySlot) => void }) {
  const href = useAdminHref();
  const movable = canApprove && slot.approved && RESCHEDULABLE.includes(slot.stage);
  return (
    <li className="adm-appt-slot">
      <Link href={href(orderPath(slot.code))} className="adm-appt-link">
        <span className="adm-appt-name">{slot.customer_name}</span>
        <span className="adm-appt-sub">
          {slot.code}، {slot.services.length > 0 ? slot.services.join(" + ") : slot.service_label}، {slot.vehicle_label}
        </span>
      </Link>
      <span className="adm-appt-side">
        {slot.approved ? <Chip tone="outline" icon="calendarCheck">معتمد</Chip> : <Chip tone="dashed">موعد مقترح</Chip>}
        {movable ? (
          <button type="button" className="btn btn-secondary adm-appt-move" onClick={() => onReschedule(slot)} aria-label={`أجّل موعد ${slot.code}`}>
            أجّل
          </button>
        ) : null}
      </span>
    </li>
  );
}

/** يوم واحد لمجموعة: كل أوقات الدوام، والمشغول منها بطلباته وسعته */
function DayGroup({
  data,
  group,
  slots,
  canApprove,
  onReschedule,
}: {
  data: AppointmentsData;
  group: ServiceGroup;
  slots: TodaySlot[];
  canApprove: boolean;
  onReschedule: (slot: TodaySlot) => void;
}) {
  const cap = capacityOf(data, group);
  const byTime = new Map<string, TodaySlot[]>();
  for (const s of slots) byTime.set(s.time, [...(byTime.get(s.time) ?? []), s]);
  const times = group === "other" ? [...byTime.keys()].sort() : [...new Set([...data.times, ...byTime.keys()])].sort();
  return (
    <section className="card adm-sec adm-appt-group" aria-label={SERVICE_GROUP_LABELS[group]}>
      <div className="adm-sec-hd">
        <h2 className="adm-sec-title">{SERVICE_GROUP_LABELS[group]}</h2>
        <span className="adm-appt-cap">{cap === null ? "السعة: بلا حد" : `السعة: ${cap} في الموعد`}</span>
      </div>
      <ul className="adm-appt-times">
        {times.map((time) => {
          const own = byTime.get(time) ?? [];
          const full = cap !== null && own.length >= cap;
          return (
            <li key={time} className={`adm-appt-time${own.length === 0 ? " is-free" : ""}`}>
              <span className="adm-appt-clock">{time}</span>
              <span className="adm-appt-body">
                {own.length === 0 ? (
                  <span className="adm-appt-empty">متاح</span>
                ) : (
                  <ul className="adm-appt-list">
                    {own.map((s) => (
                      <SlotLine key={s.id} slot={s} canApprove={canApprove} onReschedule={onReschedule} />
                    ))}
                  </ul>
                )}
              </span>
              <span className="adm-appt-count">
                {own.length > 0 ? (cap === null ? `${own.length}` : `${own.length}/${cap}`) : null}
                {full ? <Chip tone="outline">ممتلئ</Chip> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * مواعيد اليوم أو الأسبوع لكل مجموعة خدمة (برومت v3.0 §5.1): الميزان والكهرباء (و«أخرى» لما لا خدمة
 * مصنفة فيه) بسعة كل موعد من الإعداد، والمعتمد والمقترح بوسمه، والتأجيل للمعتمد لمن يملك approve.
 * اليوم: كل أوقات الدوام مع المتاح. الأسبوع: بطاقة لكل يوم بمواعيده.
 */
export function AppointmentsBoard({ data, canApprove }: { data: AppointmentsData; canApprove: boolean }) {
  const [filter, setFilter] = useState<GroupFilter>("all");
  const [moving, setMoving] = useState<TodaySlot | null>(null);

  const shown = useMemo(() => (filter === "all" ? data.slots : data.slots.filter((s) => s.groups.includes(filter))), [data.slots, filter]);
  const counts = useMemo(() => {
    const c: Record<GroupFilter, number> = { all: data.slots.length, alignment: 0, electrical: 0, other: 0 };
    for (const s of data.slots) for (const g of s.groups) c[g]++;
    return c;
  }, [data.slots]);

  const groups: ServiceGroup[] = SERVICE_GROUPS.filter((g) => (filter === "all" || filter === g) && (g !== "other" || counts.other > 0));

  return (
    <div className="adm-appt">
      <div className="layers adm-appt-filters" role="group" aria-label="مجموعة الخدمة">
        <FilterChip pressed={filter === "all"} onClick={() => setFilter("all")} count={counts.all}>
          الكل
        </FilterChip>
        {SERVICE_GROUPS.filter((g) => g !== "other" || counts.other > 0).map((g) => (
          <FilterChip key={g} pressed={filter === g} onClick={() => setFilter(g)} count={counts[g]}>
            {SERVICE_GROUP_LABELS[g]}
          </FilterChip>
        ))}
      </div>

      {data.view === "day" ? (
        data.days[0]?.closed ? (
          <EmptyState icon="calendar" title={data.days[0].holiday ? `عطلة: ${data.days[0].holiday}` : "المركز مقفل هذا اليوم"}>
            ما يُحجز موعد في يوم مقفل. اختر يوماً ثانياً من الأسهم فوق.
          </EmptyState>
        ) : (
          <div className="adm-appt-groups">
            {groups.map((g) => (
              <DayGroup key={g} data={data} group={g} slots={shown.filter((s) => s.groups.includes(g))} canApprove={canApprove} onReschedule={setMoving} />
            ))}
          </div>
        )
      ) : (
        <div className="adm-appt-week">
          {data.days.map((day) => {
            const own = shown.filter((s) => s.date === day.date);
            return (
              <section key={day.date} className={`card adm-appt-day${day.date === data.today ? " is-today" : ""}${day.closed ? " is-closed" : ""}`} aria-label={formatRiyadhDay(day.date)}>
                <h2 className="adm-appt-day-title">
                  {formatRiyadhDay(day.date)}
                  {day.date === data.today ? <Chip tone="live">اليوم</Chip> : null}
                  {day.closed ? <Chip tone="outline">{day.holiday ?? "مقفل"}</Chip> : null}
                </h2>
                {own.length === 0 ? (
                  <p className="adm-appt-empty">{day.closed ? "ما فيه دوام" : "ما فيه مواعيد"}</p>
                ) : (
                  <ul className="adm-appt-list">
                    {own.map((s) => (
                      <li key={s.id} className="adm-appt-weekrow">
                        <span className="adm-appt-clock">{s.time}</span>
                        <ul className="adm-appt-list">
                          <SlotLine slot={s} canApprove={canApprove} onReschedule={setMoving} />
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {data.slots.length === 0 && !(data.view === "day" && data.days[0]?.closed) ? (
        <EmptyState icon="calendar" title={data.view === "day" ? "ما فيه مواعيد هذا اليوم" : "ما فيه مواعيد هذا الأسبوع"}>
          الموعد يظهر هنا لما يحجز عميل، أو تعتمد موعد طلب من «الطلبات».
        </EmptyState>
      ) : null}

      <RescheduleDialog slot={moving} times={data.times} capacity={data.capacity} minDate={data.today} onClose={() => setMoving(null)} />
    </div>
  );
}
