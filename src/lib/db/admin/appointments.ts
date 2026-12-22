import "server-only";
/**
 * قراءات قسم المواعيد (برومت v3.0 §5.1 و§5.3): مواعيد يوم أو أسبوع (المعتمدة والمقترحة) لكل مجموعة خدمة،
 * ومعها أوقات الحجز (booking_periods: كل نصف ساعة داخل فترتي الدوام) وأيام الإغلاق والعطل والسعة من
 * الإعداد slot_capacity (بلا مفتاح = بلا حد). بجلسة الموظف عبر المنفّذ، والتأجيل بدالة القاعدة
 * order_reschedule (صلاحية approve).
 */
import { weekOf } from "@/components/admin/today/model";
import type { SlotCapacity, TodaySlot } from "@/components/admin/today/types";
import { riyadhDate } from "@/lib/domain/working-hours";
import type { Executor } from "../exec/types";
import { loadClockSettings, loadSlotsBetween } from "./today";

export interface AppointmentDay {
  date: string;
  /** يوم إغلاق أسبوعي (الجمعة) أو عطلة */
  closed: boolean;
  /** اسم العطلة إن كان عطلة */
  holiday: string | null;
}

export interface AppointmentsData {
  view: "day" | "week";
  /** اليوم المعروض (للأسبوع: اليوم الذي يحويه الأسبوع) */
  date: string;
  /** اليوم الحالي بتوقيت الرياض */
  today: string;
  days: AppointmentDay[];
  slots: TodaySlot[];
  /** كل أوقات الموعد المتاحة بالترتيب (من فترات الحجز) */
  times: string[];
  capacity: SlotCapacity;
}

/** تاريخ صالح «YYYY-MM-DD» أو اليوم. القيم الخارجة عن النطاق المعقول تُردّ لليوم */
export function normalizeDateParam(value: string | null | undefined, today: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return today;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return today;
  const year = Number(value.slice(0, 4));
  return year >= 2024 && year <= 2100 ? value : today;
}

export async function loadAppointments(
  db: Executor,
  params: { view: "day" | "week"; date: string | null },
  staff: { role: string; permissions: readonly string[] },
  now: number = Date.now(),
): Promise<AppointmentsData> {
  const today = riyadhDate(now);
  const date = normalizeDateParam(params.date, today);
  const [settings, rules, periods] = await Promise.all([
    loadClockSettings(db),
    db.selectOne("booking_rules", { columns: ["closed_weekdays", "week_starts_on"] }),
    db.select("booking_periods", { columns: ["key", "slots", "sort"], order: [{ column: "sort" }] }),
  ]);
  const dates = params.view === "week" ? weekOf(date, rules?.week_starts_on ?? 6) : [date];
  const closedWeekdays = rules?.closed_weekdays ?? settings.hours.closed_weekdays;
  const holidays = new Map(settings.holidays.map((h) => [h.date, h.name]));
  const fullPhone = staff.role === "leader" || staff.permissions.includes("view_full_phone");
  const slots = await loadSlotsBetween(db, dates[0], dates[dates.length - 1], { fullPhone });
  const days: AppointmentDay[] = dates.map((date) => {
    const holiday = holidays.get(date) ?? null;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    return { date, holiday, closed: holiday !== null || closedWeekdays.includes(weekday) };
  });
  const times = [...new Set(periods.flatMap((p) => p.slots))].sort();
  return {
    view: params.view,
    date,
    today,
    days,
    slots,
    times,
    capacity: { alignment: settings.slot_capacity.alignment ?? null, electrical: settings.slot_capacity.electrical ?? null },
  };
}

/** قالب رسالة التأجيل (message_templates.key = 'reschedule') إن وُجد، وإلا null فلا رابط واتساب */
export async function loadRescheduleTemplate(db: Executor): Promise<string | null> {
  const row = await db.selectOne("message_templates", { columns: ["key", "body"], filters: [{ column: "key", op: "eq", value: "reschedule" }] });
  return row?.body ?? null;
}
