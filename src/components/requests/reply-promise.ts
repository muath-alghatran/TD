/**
 * موعد الرد الفعلي على الطلب (برومت v3.0: القرار 10، والملحق ب البند 2): الإرسال + 12 ساعة، والموعد الذي
 * يقع خارج الدوام ينتقل لأول دوام تالٍ + ساعتين. العميل يرى الموعد يوماً وساعة («نرد قبل السبت 11:00»)،
 * والنصوص العامة تذكر القاعدة نفسها بأرقام الإعدادات. الحساب كله من src/lib/domain (لا تكرار للمنطق)،
 * وهذا الملف صياغة فقط — آمن للمتصفح والخادم.
 */
import { DEFAULT_REPLY_WINDOW_HOURS, replyClock, replyDueAt, type DeadlineSettings, type ReplyTimer } from "@/lib/domain/deadlines";
import type { Instant } from "@/lib/domain/types";
import { DEFAULT_OUTSIDE_HOURS_OFFSET_HOURS, formatRiyadhDayTime, type HolidayInput, type Season, type WorkingHoursInput } from "@/lib/domain/working-hours";

/** ما يلزم من الإعدادات العامة (getPublicSettings) لحساب المهل */
export interface DeadlineSettingsSource {
  hours: WorkingHoursInput;
  holidays?: readonly HolidayInput[] | null;
  seasons?: readonly Season[] | null;
  reply_window_hours?: number | null;
  payment_window_hours?: number | null;
  outside_hours_offset_hours?: number | null;
}

function periodsOf(hours: WorkingHoursInput): { from: string; to: string }[] {
  const periods = "periods" in hours ? hours.periods : hours.opening_periods;
  return periods.map(({ from, to }) => ({ from, to }));
}

/**
 * إعدادات المهل كائناً صغيراً يُمرَّر من الصفحة الثابتة إلى المتصفح (JSON): الدوام بفتراته فقط، والعطل،
 * والمواسم بدوامها، ومدد الرد والدفع والإزاحة.
 */
export function deadlineSettingsFrom(source: DeadlineSettingsSource): DeadlineSettings {
  return {
    hours: { closed_weekdays: [...source.hours.closed_weekdays], periods: periodsOf(source.hours) },
    holidays: (source.holidays ?? []).map((h) => (typeof h === "string" ? { date: h } : { date: h.date, ...(h.to ? { to: h.to } : {}) })),
    seasons: (source.seasons ?? []).map((s) => ({
      from: s.from,
      to: s.to,
      ...(s.hours ? { hours: { closed_weekdays: [...s.hours.closed_weekdays], periods: periodsOf(s.hours) } } : {}),
    })),
    reply_window_hours: source.reply_window_hours ?? DEFAULT_REPLY_WINDOW_HOURS,
    payment_window_hours: source.payment_window_hours ?? null,
    outside_hours_offset_hours: source.outside_hours_offset_hours ?? DEFAULT_OUTSIDE_HOURS_OFFSET_HOURS,
  };
}

/** «ساعة» و«ساعتين» و«3 ساعات» و«12 ساعة» — بعد «خلال» */
export function hoursPhrase(hours: number): string {
  const n = Math.max(0, Math.round(hours));
  if (n === 1) return "ساعة";
  if (n === 2) return "ساعتين";
  if (n >= 3 && n <= 10) return `${n} ساعات`;
  return `${n} ساعة`;
}

/**
 * القاعدة نصاً للأسطر العامة («خلال 12 ساعة» تذكر القاعدة، الملحق ب 2):
 * «نرد خلال 12 ساعة من إرسال طلبك، وإذا خلصت المهلة خارج الدوام نرد في أول ساعتين من الدوام اللي بعدها».
 */
export function replyRuleText(settings: Pick<DeadlineSettings, "reply_window_hours" | "outside_hours_offset_hours">): string {
  const window = settings.reply_window_hours ?? DEFAULT_REPLY_WINDOW_HOURS;
  const offset = settings.outside_hours_offset_hours ?? DEFAULT_OUTSIDE_HOURS_OFFSET_HOURS;
  return `نرد خلال ${hoursPhrase(window)} من إرسال طلبك، وإذا خلصت المهلة خارج الدوام نرد في أول ${hoursPhrase(offset)} من الدوام اللي بعدها`;
}

/** موعد الرد الفعلي لطلب مرسل (مع إيقاف «بانتظار بيانات منك» إن وُجد) */
export function replyDue(timer: ReplyTimer, settings: DeadlineSettings): Date {
  return replyDueAt(timer, settings);
}

/** «السبت 11:00» — وبعد 6 أيام فأكثر من الإرسال يُضاف التاريخ */
export function replyDueLabel(timer: ReplyTimer, settings: DeadlineSettings): string {
  return formatRiyadhDayTime(replyDue(timer, settings), timer.submitted_at);
}

/**
 * سطر الموعد كما يراه العميل: «نرد قبل السبت 11:00». الطلب الذي ينتظر بيانات العميل عدّاده متوقف،
 * فلا موعد حتى يكمل بياناته.
 */
export function replyDueText(timer: ReplyTimer, settings: DeadlineSettings, now?: Instant): string {
  if (timer.awaiting_since != null) return "العدّاد متوقف حتى تكمل بياناتك، ونرد بعدها في موعده";
  if (now !== undefined && replyClock(timer, now, settings).overdue) return `موعد الرد كان ${replyDueLabel(timer, settings)}`;
  return `نرد قبل ${replyDueLabel(timer, settings)}`;
}
