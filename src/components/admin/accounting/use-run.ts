"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useToast } from "@/components/admin/kit/Toast";
import type { AccountingResult } from "@/lib/actions/admin/accounting";

/**
 * تشغيل إجراء المحاسبة من المتصفح: ينفّذ نداء الخادم، وعند النجاح يعرض إشعاراً بما تم ويحدّث الصفحة،
 * وعند الفشل يرجع النص العربي ليظهر في النافذة أو بجانب الحقل. يرجع null للنجاح، أو نص الخطأ.
 */
export function useRun() {
  const router = useRouter();
  const toast = useToast();
  return useCallback(
    async <T extends object>(call: () => Promise<AccountingResult<T>>, message: string, onOk?: (value: T) => void, undo?: { label?: string; onUndo: () => void | Promise<void> }): Promise<string | null> => {
      let result: AccountingResult<T>;
      try {
        result = await call();
      } catch {
        return "ما تم الإجراء. تأكد من الاتصال وحاول مرة ثانية.";
      }
      if (!result.ok) return result.error;
      onOk?.(result);
      toast.show({ message, tone: "success", undo });
      router.refresh();
      return null;
    },
    [router, toast],
  );
}

/** ينزّل نصاً كملف (CSV) من المتصفح */
export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
