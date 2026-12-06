/**
 * قراءة وكتابة المخزن التجريبي على localStorage. كل كتابة تطلق حدث التغيّر المحلي للنافذة
 * نفسها، والمتصفح يطلق حدث «storage» في النوافذ الأخرى على نفس الجهاز — فاللوحة والعميل
 * جنب بعض يتحدثون لحظياً (src/lib/demo/hooks.ts يستمع للاثنين).
 */
import { notifyLocalChange } from "@/lib/local-events";

export const DEMO_KEYS = {
  user: "td-demo-user",
  requests: "td-demo-requests",
  prices: "td-demo-prices",
  role: "td-demo-role",
  documents: "td-demo-documents",
} as const;

export type DemoKey = (typeof DEMO_KEYS)[keyof typeof DEMO_KEYS];

export function readRaw(key: DemoKey): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function readJson<T>(key: DemoKey, fallback: T): T {
  const raw = readRaw(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: DemoKey, value: unknown): void {
  if (typeof window === "undefined") return;
  if (value === null || value === undefined) window.localStorage.removeItem(key);
  else window.localStorage.setItem(key, JSON.stringify(value));
  notifyLocalChange();
}
