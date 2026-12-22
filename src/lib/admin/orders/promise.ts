/**
 * سطرا الوعد وساعة القطع في رسالة الاعتماد وصفحة الطلب (الملحق ب 5.1 و6.6 و10.11): الوعد بمداه ومصدره
 * وتاريخه الأكيد إن دُفع اليوم، وساعة القطع الفعلية = موعد استلام الناقل ناقص التجهيز من ساعات الدوام.
 * كل ما ينقص (موعد استلام، مدة تجهيز، أيام وعد) يسقط سطره بدل أن يُخترع. دوال صافية.
 */
import type { Instant } from "@/lib/domain/types";
import {
  cutoffTime,
  formatRiyadhDay,
  hoursOn,
  promiseDate,
  riyadhDate,
  type WorkingCalendar,
} from "@/lib/domain/working-hours";

export interface PromiseLinesInput {
  /** أيام الوعد بالمدى (من الطلب أو لقطة الاعتماد)، أو null */
  days_min: number | null;
  days_max: number | null;
  /** اسم المصدر «حائل» أو «الرياض» */
  originName: string | null;
  /** موعد استلام الناقل لهذا المصدر «HH:MM»، ومدة التجهيز بالساعات (cutoff_prep_hours) */
  pickupTime: string | null;
  prepHours: number | null;
  calendar: WorkingCalendar;
  now: Instant;
}

export interface PromiseLines {
  promiseLine: string | null;
  cutoffLine: string | null;
  /** ساعة القطع «HH:MM»، أو null */
  cutoff: string | null;
  /** أقرب تسليم متوقع لو دُفع الآن «YYYY-MM-DD»، أو null */
  expectedDate: string | null;
}

/** «3 أيام عمل» أو «من 2 إلى 4 أيام عمل» */
export function daysRangeText(
  min: number | null,
  max: number | null,
): string | null {
  const lo = min ?? max;
  const hi = max ?? min;
  if (lo == null || hi == null) return null;
  const word = (n: number) =>
    n === 1
      ? "يوم عمل"
      : n === 2
        ? "يومين عمل"
        : n <= 10
          ? `${n} أيام عمل`
          : `${n} يوم عمل`;
  return lo === hi ? word(hi) : `من ${lo} إلى ${hi} أيام عمل`;
}

export function promiseLines(input: PromiseLinesInput): PromiseLines {
  const today = riyadhDate(input.now);
  let cutoff: string | null = null;
  if (input.pickupTime && input.prepHours != null)
    cutoff = cutoffTime(
      input.pickupTime,
      input.prepHours,
      hoursOn(today, input.calendar),
    );

  const range = daysRangeText(input.days_min, input.days_max);
  const maxDays = input.days_max ?? input.days_min;
  const expectedDate =
    maxDays != null
      ? promiseDate(input.now, maxDays, cutoff, input.calendar)
      : null;

  let promiseLine: string | null = null;
  if (range) {
    const from = input.originName ? ` من ${input.originName}` : "";
    promiseLine = `الوعد: ${range}${from} بعد الدفع${expectedDate ? `، وأقرب تسليم لو دفعت اليوم ${formatRiyadhDay(expectedDate)} (${expectedDate})` : ""}.`;
  }
  const cutoffLine = cutoff
    ? `ساعة القطع اليوم ${cutoff}: الدفع قبلها يبدأ عدّ الوعد من اليوم، وبعدها من يوم العمل التالي.`
    : null;
  return { promiseLine, cutoffLine, cutoff, expectedDate };
}
