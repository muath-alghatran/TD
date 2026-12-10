"use client";

/**
 * خطاف وثائق الصيانة من المخزن التجريبي. منفصل عن hooks.ts حتى لا تحمل كل صفحة مولّد الوثيقة
 * وقواعد الضمان معه: يستورده كراجي وصفحة الوثيقة وصفحة التحقق فقط.
 */
import { useSyncExternalStore } from "react";
import type { MaintenanceDocumentRow } from "@/data/maintenance-documents";
import { readDocuments, sortDocumentsNewestFirst } from "./documents";
import { cached, subscribe } from "./hooks";
import { DEMO_KEYS } from "./storage";

const NO_DOCUMENTS: MaintenanceDocumentRow[] = [];
const readDocumentsSnapshot = cached(DEMO_KEYS.documents, () => {
  const rows = readDocuments();
  return rows.length > 0 ? sortDocumentsNewestFirst(rows) : NO_DOCUMENTS;
});

/** وثائق الصيانة المولّدة على هذا الجهاز، الأحدث أولاً (وعلى الخادم فارغة) */
export function useDemoDocuments(): MaintenanceDocumentRow[] {
  return useSyncExternalStore(subscribe, readDocumentsSnapshot, () => NO_DOCUMENTS);
}
