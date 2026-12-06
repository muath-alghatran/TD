"use client";

/**
 * خطافات قراءة المخزن التجريبي عبر useSyncExternalStore — لقطة الخادم ثابتة (فارغة أو السعر
 * الأساسي) فلا أخطاء hydration، ثم تُقرأ لقطة المتصفح بعد التحميل وتتحدث مع كل كتابة في هذه
 * النافذة (حدث محلي) أو في نافذة ثانية على نفس الجهاز (حدث storage).
 */
import { useSyncExternalStore } from "react";
import { LOCAL_CHANGE_EVENT } from "@/lib/local-events";
import type { MaintenanceDocumentRow } from "@/data/maintenance-documents";
import { readRole, readUser } from "./auth";
import { readDocuments, sortDocumentsNewestFirst } from "./documents";
import { readPriceOverrides } from "./prices";
import { filterRequests } from "./requests";
import { DEMO_KEYS, readRaw, type DemoKey } from "./storage";
import type { DemoRole, DemoUser, PriceOverrides, RequestRow } from "./types";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(LOCAL_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LOCAL_CHANGE_EVENT, onChange);
  };
}

/** لقطة ثابتة المرجع: لا يُعاد التحليل إلا إذا تغيّر النص المخزّن */
function cached<T>(key: DemoKey, parse: () => T): () => T {
  let lastRaw: string | null | undefined;
  let lastValue: T;
  return () => {
    const raw = readRaw(key);
    if (raw !== lastRaw) {
      lastRaw = raw;
      lastValue = parse();
    }
    return lastValue;
  };
}

const NO_REQUESTS: RequestRow[] = [];
const NO_OVERRIDES: PriceOverrides = {};

const readRequestsSnapshot = cached(DEMO_KEYS.requests, () => {
  try {
    const raw = readRaw(DEMO_KEYS.requests);
    const rows = raw ? (JSON.parse(raw) as RequestRow[]) : [];
    return Array.isArray(rows) ? filterRequests(rows) : NO_REQUESTS;
  } catch {
    return NO_REQUESTS;
  }
});
const NO_DOCUMENTS: MaintenanceDocumentRow[] = [];
const readDocumentsSnapshot = cached(DEMO_KEYS.documents, () => {
  const rows = readDocuments();
  return rows.length > 0 ? sortDocumentsNewestFirst(rows) : NO_DOCUMENTS;
});
const readUserSnapshot = cached(DEMO_KEYS.user, readUser);
const readPricesSnapshot = cached(DEMO_KEYS.prices, readPriceOverrides);
const readRoleSnapshot = cached(DEMO_KEYS.role, readRole);

/** كل الطلبات، الأحدث أولاً — للوحة التحكم */
export function useDemoRequests(): RequestRow[] {
  return useSyncExternalStore(subscribe, readRequestsSnapshot, () => NO_REQUESTS);
}

/** العميل الداخل، أو null (وعلى الخادم دائماً null) */
export function useDemoUser(): DemoUser | null {
  return useSyncExternalStore(subscribe, readUserSnapshot, () => null);
}

/** طلبات العميل الداخل فقط */
export function useMyRequests(): RequestRow[] {
  const user = useDemoUser();
  const all = useDemoRequests();
  if (!user) return NO_REQUESTS;
  return all.filter((r) => r.customer_phone === user.phone);
}

export function usePriceOverrides(): PriceOverrides {
  return useSyncExternalStore(subscribe, readPricesSnapshot, () => NO_OVERRIDES);
}

export function useDemoRole(): DemoRole {
  return useSyncExternalStore(subscribe, readRoleSnapshot, () => "supervisor" as DemoRole);
}

/** وثائق الصيانة المولّدة على هذا الجهاز، الأحدث أولاً (وعلى الخادم فارغة) */
export function useDemoDocuments(): MaintenanceDocumentRow[] {
  return useSyncExternalStore(subscribe, readDocumentsSnapshot, () => NO_DOCUMENTS);
}
