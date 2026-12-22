"use client";

import { useNow } from "@/lib/local-store";
import { AdminIcon } from "./AdminIcon";
import { countdownState, type Instant } from "./time";

/**
 * الوقت الباقي على مهلة (وعد الرد 12 ساعة، ورابط الدفع): «باقي 3س 20د»، ويتلون بلون الحالة الحية في
 * آخر ساعتين (URGENT_WINDOW_MS)، ويمتلئ حين يتأخر، ويُكتب «متوقف» والطلب ينتظر العميل. النص يقول
 * الحالة دائماً فلا يعتمد على اللون وحده، والجملة كاملة لقارئ الشاشة. يتحدث كل 30 ثانية، وقبل الترطيب
 * يكتب الموعد نفسه («قبل السبت 11:00») فلا يختلف الخادم عن المتصفح.
 *
 *   const clock = replyClock(request, now, settings);       // src/lib/domain/deadlines.ts
 *   <CountdownBadge due={clock.due} paused={clock.paused} frozenMs={clock.remaining_ms} />
 */
export function CountdownBadge({
  due,
  paused = false,
  frozenMs = null,
  className,
}: {
  due: Instant | null | undefined;
  paused?: boolean;
  frozenMs?: number | null;
  className?: string;
}) {
  const now = useNow();
  const state = countdownState({ due, nowMs: now, paused, frozenMs });
  const hot = state.tone === "urgent" || state.tone === "overdue";
  return (
    <span className={`adm-cd is-${state.tone}${className ? ` ${className}` : ""}`} title={state.label}>
      {hot ? <span className="live-dot" aria-hidden="true" /> : <AdminIcon name="clock" size={14} strokeWidth={1.75} />}
      <span aria-hidden="true">{state.text}</span>
      <span className="visually-hidden">{state.label}</span>
    </span>
  );
}
