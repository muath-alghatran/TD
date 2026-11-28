/**
 * حساب عدّاد الوعد (docs/brief-v1.2.md §4.7): يعدّ تنازلياً من وقت إرسال الطلب + مدة الرد،
 * ويثبت على الصفر. دوال صافية تُختبر بلا متصفح.
 */

export interface CountdownState {
  /** «09:42:18» */
  clock: string;
  /** المنقضي من المدة، من 0 إلى 100 */
  elapsedPercent: number;
  /** انتهت المدة: العدّاد ثابت على 00:00:00 */
  done: boolean;
}

function two(n: number): string {
  return String(n).padStart(2, "0");
}

/** الثواني الباقية ← «HH:MM:SS» (الساعات قد تتجاوز خانتين لمدة طويلة) */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
}

/**
 * حالة العدّاد عند لحظة معيّنة. وقت إرسال غير صالح أو في المستقبل (ساعة الجهاز متأخرة) يُعامل
 * كأن الطلب أُرسل الآن: العدّاد عند المدة كاملة، لا أكثر منها.
 */
export function countdownState(createdAt: string, nowSeconds: number, windowHours: number): CountdownState {
  const windowSeconds = Math.max(1, Math.round(windowHours * 3600));
  const created = Date.parse(createdAt);
  const createdSeconds = Number.isFinite(created) ? Math.floor(created / 1000) : nowSeconds;
  const elapsed = Math.min(windowSeconds, Math.max(0, nowSeconds - createdSeconds));
  const left = windowSeconds - elapsed;
  return {
    clock: formatClock(left),
    elapsedPercent: Math.round((elapsed / windowSeconds) * 100),
    done: left === 0,
  };
}
