"use client";

import { CENTER } from "@/lib/center-info";
import { countdownState, formatClock } from "@/lib/countdown";
import { toArabicDigits } from "@/lib/format";
import { useNowSeconds } from "@/lib/use-now";

/**
 * عدّاد الوعد الحي (§4.7): يظهر والطلب «تحت المراجعة» فقط. يعدّ تنازلياً من وقت الإرسال + مدة
 * الرد (src/data/site.ts) بصيغة HH:MM:SS كل ثانية، ويثبت على 00:00:00 عند انتهائها بلا نص جديد.
 * شريط التقدم (المنقضي من المدة) يظهر في الفاتح فقط — الرمز --cd-bar في globals.css.
 */
export function PromiseCountdown({ createdAt, className }: { createdAt: string; className?: string }) {
  const now = useNowSeconds();
  const hours = CENTER.replyHours;
  // قبل قراءة الساعة (الخادم والترطيب): المدة كاملة، فلا يقفز الارتفاع حين تبدأ
  const state = now === null ? { clock: formatClock(hours * 3600), elapsedPercent: 0, done: false } : countdownState(createdAt, now, hours);

  return (
    <div className={`cell cd${className ? ` ${className}` : ""}`}>
      <div className="cd-row">
        <div className="cd-say">
          <span className="cd-say-main">الرد على واتساب</span>{" "}
          <span className="cd-say-sub">خلال {toArabicDigits(hours)} ساعة كحد أقصى</span>
        </div>
        <div className="cd-clock">
          {/* role="timer" لا يُقرأ مع كل ثانية (aria-live مطفأ ضمناً)، ويُقرأ عند الوصول إليه */}
          <span className="cd-digits" role="timer" aria-atomic="true">
            {state.clock}
          </span>{" "}
          <span className="cd-left">باقي على الرد</span>
        </div>
      </div>
      <div
        className="cd-bar"
        role="progressbar"
        aria-label="الوقت المنقضي من مدة الرد"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={state.elapsedPercent}
      >
        <i style={{ width: `${state.elapsedPercent}%` }} />
      </div>
    </div>
  );
}
