"use client";

/**
 * العميل الداخل في المتصفح: مخزن واحد يقرؤه زر الحساب وبوابة الدخول وصفحة الدخول. الحقيقة في الخادم
 * (getCustomerSession)، والمخزن نسخة تُحمَّل مرة لكل تحميل صفحة وتتحدث بعد الدخول والخروج.
 *
 * - الزائر لا يسأل الخادم أبداً: كوكي العلامة «td-auth» (بلا بيانات) غائب ← غير داخل فوراً.
 * - على الخادم وأثناء الترطيب: غير جاهز وبلا عميل (نفس سلوك المخزن التجريبي)، فلا عدم تطابق.
 * - الدخول أو الخروج في تبويب يُبلغ التبويبات الأخرى (حدث storage) فتسأل الخادم من جديد.
 */
import { useSyncExternalStore } from "react";
import { getCustomerSession, signOutCustomer as signOutAction } from "@/lib/actions/auth";
import { AUTH_EVENT_KEY, AUTH_HINT_COOKIE } from "@/lib/db/auth/constants";
import type { ClientCustomer } from "@/lib/db/auth/types";
import { DEMO_KEYS, writeJson } from "@/lib/demo/storage";

export interface CustomerState {
  /** false حتى يُعرف (على الخادم، وقبل رد الخادم لمن عليه علامة الدخول) */
  ready: boolean;
  user: ClientCustomer | null;
}

const SERVER_STATE: CustomerState = { ready: false, user: null };
let state: CustomerState = SERVER_STATE;
const listeners = new Set<() => void>();
let loading: Promise<ClientCustomer | null> | null = null;
let started = false;

function emit(next: CustomerState): void {
  state = next;
  listeners.forEach((listener) => listener());
}

/** علامة «داخل» على الجهاز (يضعها الخادم عند الدخول ويحذفها عند الخروج) */
export function hasAuthHint(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((part) => part.trim() === `${AUTH_HINT_COOKIE}=1`);
}

/**
 * مؤقت حتى تنتقل «طلباتي» والطلبات للقاعدة (الموجة 3): الشاشات التجريبية تقرأ العميل من td-demo-user
 * (src/lib/demo/hooks.ts)، فيُنسخ إليه العميل الداخل ويُمسح عند الخروج، فتبقى مسارات الطلب الحالية تعمل.
 */
function mirrorDemoUser(user: ClientCustomer | null): void {
  try {
    writeJson(DEMO_KEYS.user, user ? { name: user.name, phone: user.phone, signed_in_at: new Date().toISOString() } : null);
  } catch {
    // التخزين المحلي غير متاح: الشاشات التجريبية وحدها تتأثر
  }
}

function broadcast(): void {
  try {
    window.localStorage.setItem(AUTH_EVENT_KEY, String(Date.now()));
  } catch {
    // التخزين المحلي غير متاح: التبويبات الأخرى تعرف عند تحميلها التالي
  }
}

/** يسأل الخادم عن الجلسة (نداء واحد مهما تكرر الطلب) ويحدّث المخزن */
export function refreshCustomer(): Promise<ClientCustomer | null> {
  loading ??= getCustomerSession()
    .then(
      (user) => {
        if (user && (user.phone !== state.user?.phone || user.name !== state.user?.name)) mirrorDemoUser(user);
        emit({ ready: true, user });
        return user;
      },
      () => {
        // تعذّر الاتصال: يبقى ما نعرفه
        emit({ ready: true, user: state.user });
        return state.user;
      },
    )
    .finally(() => {
      loading = null;
    });
  return loading;
}

function start(): void {
  if (started) return;
  started = true;
  if (hasAuthHint()) void refreshCustomer();
  else queueMicrotask(() => emit({ ready: true, user: null }));
  window.addEventListener("storage", (event) => {
    if (event.key === AUTH_EVENT_KEY) void refreshCustomer();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
  };
}

export function useCustomerState(): CustomerState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_STATE,
  );
}

/** العميل الداخل، أو null (على الخادم وقبل المعرفة وللزائر) */
export function useCustomer(): ClientCustomer | null {
  return useCustomerState().user;
}

/** بعد الدخول أو الخروج: يحدّث المخزن ويُبلغ التبويبات الأخرى */
export function setCustomer(user: ClientCustomer | null): void {
  mirrorDemoUser(user);
  emit({ ready: true, user });
  broadcast();
}

export async function signOutCustomer(): Promise<void> {
  try {
    await signOutAction();
  } finally {
    setCustomer(null);
  }
}
