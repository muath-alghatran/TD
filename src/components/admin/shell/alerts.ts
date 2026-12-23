"use client";

/**
 * تنبيه الطلب الجديد (برومت v3.0 §5.2): صوت اختياري وتنبيه المتصفح «إن سمح به المستخدم». الاختياران
 * على الجهاز (localStorage) ومطفآن حتى يفعّلهما الموظف من الجرس، والصوت يُولَّد بـ Web Audio بلا ملف،
 * والإذن يُطلب من المتصفح عند التفعيل فقط (ضغطة المستخدم).
 */
import { useMemo, useSyncExternalStore } from "react";

export interface AlertPrefs {
  sound: boolean;
  browser: boolean;
}

const PREFS_KEY = "td-adm-alerts";
const PREFS_EVENT = "td-adm-alerts";
const OFF: AlertPrefs = { sound: false, browser: false };

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(PREFS_KEY);
  } catch {
    return null;
  }
}

function parsePrefs(raw: string | null): AlertPrefs {
  if (!raw) return OFF;
  try {
    const v = JSON.parse(raw) as Partial<AlertPrefs>;
    return { sound: v.sound === true, browser: v.browser === true };
  } catch {
    return OFF;
  }
}

function subscribePrefs(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(PREFS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(PREFS_EVENT, onChange);
  };
}

export function useAlertPrefs(): AlertPrefs {
  const raw = useSyncExternalStore(subscribePrefs, readRaw, () => null);
  return useMemo(() => parsePrefs(raw), [raw]);
}

export function setAlertPrefs(next: AlertPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // التخزين غير متاح: يبقى الاختيار حتى إعادة التحميل فقط
  }
  window.dispatchEvent(new Event(PREFS_EVENT));
}

/* — الصوت — */

let audio: AudioContext | null = null;

/** يُنادى من ضغطة المستخدم: المتصفح لا يسمح بالصوت قبلها */
export function unlockAudio(): AudioContext | null {
  try {
    if (!audio) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audio = new Ctor();
    }
    if (audio.state === "suspended") void audio.resume();
    return audio;
  } catch {
    return null;
  }
}

/** نغمتان قصيرتان (ربع ثانية تقريباً)، بلا ملف صوت */
export function playChime(): void {
  const ctx = audio ?? unlockAudio();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume();
  const t = ctx.currentTime;
  for (const [freq, offset] of [
    [880, 0],
    [1175, 0.16],
  ] as const) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t + offset);
    gain.gain.exponentialRampToValueAtTime(0.16, t + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t + offset);
    osc.stop(t + offset + 0.32);
  }
}

/* — تنبيه المتصفح — */

export function browserNotificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

function subscribeNothing(): () => void {
  return () => {};
}

/** false على الخادم، ثم دعم المتصفح الفعلي */
export function useBrowserNotificationsSupported(): boolean {
  return useSyncExternalStore(subscribeNothing, browserNotificationsSupported, () => false);
}

export type BrowserPermission = NotificationPermission | "unsupported";

export async function requestBrowserPermission(): Promise<BrowserPermission> {
  if (!browserNotificationsSupported()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** تنبيه بعنوان وسطر، والضغط عليه يرجع للوحة ويفتح الرابط */
export function showBrowserNotification(input: { title: string; body?: string | null; tag: string }, onClick?: () => void): void {
  if (!browserNotificationsSupported() || Notification.permission !== "granted") return;
  try {
    const n = new Notification(input.title, { body: input.body ?? undefined, tag: input.tag, lang: "ar", dir: "rtl" });
    n.onclick = () => {
      window.focus();
      onClick?.();
      n.close();
    };
  } catch {
    // بعض المتصفحات (أندرويد) تسمح بالتنبيه من Service Worker فقط
  }
}
