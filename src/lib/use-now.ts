"use client";

import { useSyncExternalStore } from "react";

/**
 * ساعة واحدة مشتركة تدق كل ثانية لكل العدّادات الظاهرة — مؤقت واحد مهما كثر المشتركون،
 * ويتوقف حين لا يبقى مشترك. على الخادم وأثناء الترطيب القيمة null، فلا عدم تطابق.
 */
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let seconds = 0;

function tick() {
  seconds = Math.floor(Date.now() / 1000);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === null) {
    seconds = Math.floor(Date.now() / 1000);
    timer = setInterval(tick, 1000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

function getSnapshot(): number {
  // قبل أول دقة (أو بعد توقف المؤقت) تُقرأ الساعة مباشرة
  return timer === null ? Math.floor(Date.now() / 1000) : seconds;
}

function getServerSnapshot(): null {
  return null;
}

/** الوقت الحالي بالثواني منذ epoch، يتحدث كل ثانية؛ null على الخادم وأثناء الترطيب */
export function useNowSeconds(): number | null {
  return useSyncExternalStore<number | null>(subscribe, getSnapshot, getServerSnapshot);
}
