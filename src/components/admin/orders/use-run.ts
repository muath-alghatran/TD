"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useToast } from "@/components/admin/kit/Toast";
import type { OrderActionResult } from "@/lib/actions/admin/orders";

/**
 * تشغيل إجراء قسم الطلبات من المتصفح: ينفّذ نداء الخادم، وعند النجاح يعرض إشعاراً بما تم (بتراجع حيث
 * يمكن) ويحدّث الصفحة، وعند الفشل يرجع النص العربي ليظهر في النافذة أو بجانب الحقل.
 * يرجع null للنجاح، أو نص الخطأ.
 */
export function useRun() {
  const router = useRouter();
  const toast = useToast();
  return useCallback(
    async <T extends object>(
      call: () => Promise<OrderActionResult<T>>,
      message: string,
      undo?: { label?: string; onUndo: () => void | Promise<void> },
    ): Promise<string | null> => {
      let result: OrderActionResult<T>;
      try {
        result = await call();
      } catch {
        return "ما تم الإجراء. تأكد من الاتصال وحاول مرة ثانية.";
      }
      if (!result.ok) return result.error;
      toast.show({ message, tone: "success", undo });
      router.refresh();
      return null;
    },
    [router, toast],
  );
}

/** نتيجة نداء ترجع قيمة (رابط wa.me مثلاً) أو خطأً */
export function errorOf(result: OrderActionResult<object>): string | null {
  return result.ok ? null : result.error;
}
