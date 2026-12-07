/**
 * «سيارتك الحالية» في هذه الجلسة: مسودة منتقي السيارة محفوظة في sessionStorage، فالسيارة التي
 * يختارها العميل في صفحة القطع تبقى معه في صفحة القطعة والمفاتيح والحجز والسطحة بلا سؤال ثانٍ.
 * تُمسح بإغلاق التبويب، والحفظ الدائم في «كراجي» (src/lib/garage.ts) بعد أول طلب.
 */
import { useSyncExternalStore } from "react";
import { LOCAL_CHANGE_EVENT, notifyLocalChange } from "./local-events";
import type { VehicleDraft } from "./vehicle-choice";

export const CURRENT_VEHICLE_KEY = "td-current-vehicle";

function isDraft(value: unknown): value is VehicleDraft {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  const mode = v.mode as { kind?: unknown; id?: unknown } | undefined;
  const kindOk = mode?.kind === "list" || mode?.kind === "other" || (mode?.kind === "garage" && typeof mode.id === "string");
  return kindOk && ["brand", "slug", "generationId", "year", "otherText"].every((k) => typeof v[k] === "string");
}

export function parseVehicleDraft(raw: string | null): VehicleDraft | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isDraft(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeCurrentVehicle(draft: VehicleDraft | null): void {
  if (typeof window === "undefined") return;
  try {
    if (draft) window.sessionStorage.setItem(CURRENT_VEHICLE_KEY, JSON.stringify(draft));
    else window.sessionStorage.removeItem(CURRENT_VEHICLE_KEY);
  } catch {
    // تخزين الجلسة غير حرج: الاختيار يبقى في الصفحة نفسها
  }
  notifyLocalChange();
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(LOCAL_CHANGE_EVENT, onChange);
  return () => window.removeEventListener(LOCAL_CHANGE_EVENT, onChange);
}

let lastRaw: string | null | undefined;
let lastDraft: VehicleDraft | null = null;

/** اللقطة يجب أن تبقى نفس المرجع ما دام النص المخزّن لم يتغير */
function readSnapshot(): VehicleDraft | null {
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(CURRENT_VEHICLE_KEY);
  } catch {
    raw = null;
  }
  if (raw !== lastRaw) {
    lastRaw = raw;
    lastDraft = parseVehicleDraft(raw);
  }
  return lastDraft;
}

/** مسودة السيارة المحفوظة في الجلسة، أو null (وعلى الخادم null دائماً) */
export function useStoredVehicleDraft(): VehicleDraft | null {
  return useSyncExternalStore(subscribe, readSnapshot, () => null);
}
