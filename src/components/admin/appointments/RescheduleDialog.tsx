"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { rescheduleAppointmentAction, rescheduleWhatsappAction, slotLoadAction, type SlotLoadRow } from "@/lib/actions/admin/appointments";
import { formatRiyadhDay } from "@/lib/domain/working-hours";
import { AdminIcon } from "../kit/AdminIcon";
import { Dialog } from "../kit/Dialog";
import { Field, FormRow } from "../kit/Field";
import { useToast } from "../kit/Toast";
import type { SlotCapacity, TodaySlot } from "../today/types";

/**
 * نافذة تأجيل موعد معتمد (برومت v3.0 §5.3): التاريخ والوقت الجديدان مع حِمل اليوم المختار من السعة
 * (slot_capacity)، والسبب اختياري، وقائمة بما سيحدث بالضبط قبل الزر. القاعدة ترفض موعداً غير صالح أو
 * ممتلئاً (order_reschedule) وتظهر رسالتها داخل النافذة. بعد النجاح: رسالة واتساب من القالب إن وُجد، تُفتح
 * بالضغط ولا تُرسل آلياً.
 */
export function RescheduleDialog({
  slot,
  times,
  capacity,
  minDate,
  onClose,
}: {
  slot: TodaySlot | null;
  times: readonly string[];
  capacity: SlotCapacity;
  minDate: string;
  onClose: () => void;
}) {
  const open = slot !== null;
  return (
    <Dialog open={open} onClose={onClose} labelledBy="adm-rs-title">
      {slot ? <RescheduleForm slot={slot} times={times} capacity={capacity} minDate={minDate} onClose={onClose} /> : null}
    </Dialog>
  );
}

function loadText(row: SlotLoadRow | undefined, capacity: SlotCapacity, slot: TodaySlot): string {
  if (!row) return "فاضي";
  const parts: string[] = [];
  for (const g of ["alignment", "electrical"] as const) {
    if (!slot.groups.includes(g)) continue;
    const cap = capacity[g];
    const used = row[g];
    parts.push(cap === null ? `${used}` : `${used}/${cap}`);
  }
  return parts.length > 0 ? parts.join(" و") : `${row.total}`;
}

function isFull(row: SlotLoadRow | undefined, capacity: SlotCapacity, slot: TodaySlot): boolean {
  if (!row) return false;
  return (["alignment", "electrical"] as const).some((g) => slot.groups.includes(g) && capacity[g] !== null && row[g] >= (capacity[g] ?? 0));
}

function RescheduleForm({
  slot,
  times,
  capacity,
  minDate,
  onClose,
}: {
  slot: TodaySlot;
  times: readonly string[];
  capacity: SlotCapacity;
  minDate: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [date, setDate] = useState(slot.date);
  const [time, setTime] = useState(slot.time);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ date: string; rows: SlotLoadRow[] } | null>(null);
  const load = loaded?.date === date ? loaded.rows : null;
  const [done, setDone] = useState<{ has_message: boolean } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    void slotLoadAction({ date }).then((res) => {
      if (live) setLoaded({ date, rows: res.ok ? res.rows : [] });
    });
    return () => {
      live = false;
    };
  }, [date]);

  const unchanged = date === slot.date && time === slot.time;
  const chosen = load?.find((r) => r.time === time);

  function submit() {
    setError(null);
    start(async () => {
      const res = await rescheduleAppointmentAction({ request_id: slot.id, date, time, reason: reason.trim() || null });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.show({ message: `انأجّل موعد ${slot.code} إلى ${formatRiyadhDay(res.date)} ${res.time}`, tone: "success" });
      router.refresh();
      if (res.has_message) setDone({ has_message: true });
      else onClose();
    });
  }

  async function openWhatsapp() {
    const res = await rescheduleWhatsappAction({ request_id: slot.id, date, time });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (res.url) window.open(res.url, "_blank", "noopener,noreferrer");
    onClose();
  }

  if (done) {
    return (
      <div className="adm-rs">
        <h2 id="adm-rs-title" className="adm-rs-title">
          انأجّل الموعد
        </h2>
        <p>
          الموعد الجديد: {formatRiyadhDay(date)} الساعة {time}. افتح رسالة واتساب جاهزة للعميل من القالب، وأرسلها من حساب المركز.
        </p>
        {error ? <p className="form-error">{error}</p> : null}
        <div className="adm-rs-actions">
          <button type="button" className="btn btn-primary" data-autofocus onClick={() => void openWhatsapp()}>
            <AdminIcon name="messageCircle" size={18} strokeWidth={1.75} />
            افتح رسالة واتساب للعميل
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            بدون رسالة
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="adm-rs"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h2 id="adm-rs-title" className="adm-rs-title">
        تأجيل موعد {slot.code}
      </h2>
      <p className="hint">
        {slot.customer_name}، {slot.services.length > 0 ? slot.services.join(" + ") : slot.service_label}. الموعد الحالي: {formatRiyadhDay(slot.date)} الساعة {slot.time}.
      </p>
      <FormRow cols={2}>
        <Field label="التاريخ الجديد" required>
          {(p) => <input {...p} type="date" className="input" value={date} min={minDate} onChange={(e) => setDate(e.target.value)} data-autofocus />}
        </Field>
        <Field label="الوقت الجديد" required hint={load === null ? "نحمّل حِمل اليوم…" : `الحِمل: ${loadText(chosen, capacity, slot)}`}>
          {(p) => (
            <select {...p} className="select" value={time} onChange={(e) => setTime(e.target.value)}>
              {times.map((t) => (
                <option key={t} value={t}>
                  {t}
                  {load ? ` — ${loadText(load.find((r) => r.time === t), capacity, slot)}${isFull(load.find((r) => r.time === t), capacity, slot) ? " (ممتلئ)" : ""}` : ""}
                </option>
              ))}
            </select>
          )}
        </Field>
      </FormRow>
      <Field label="سبب التأجيل" optional hint="يُسجَّل في سجل الطلب">
        {(p) => <textarea {...p} className="textarea" rows={2} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
      <ul className="adm-rs-effects" aria-label="ما سيحدث">
        <li>
          يتغير موعد الطلب من {formatRiyadhDay(slot.date)} {slot.time} إلى {formatRiyadhDay(date)} {time}.
        </li>
        <li>يُسجَّل التأجيل باسمك بالموعد القديم والجديد والسبب.</li>
        <li>ما يوصل العميل شيء تلقائياً: الرسالة تفتحها أنت من واتساب.</li>
      </ul>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="adm-rs-actions">
        <button type="submit" className="btn btn-primary" disabled={pending || unchanged || !date}>
          {pending ? "نأجّل الموعد…" : "أجّل الموعد"}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={pending}>
          ما أبغى أأجّل
        </button>
      </div>
    </form>
  );
}
