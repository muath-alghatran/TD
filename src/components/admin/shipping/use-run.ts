"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ShippingActionResult } from "@/lib/actions/admin/shipping";
import { useToast } from "../kit/Toast";

/**
 * تشغيل Server Action من مكوّن عميل: حالة الانتظار، وتنبيه النجاح أو الخطأ بنصه العربي، وتحديث الصفحة
 * بعد النجاح، والخطأ والحقل الخاطئ يبقيان للنموذج.
 */
export function useRun() {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState<string | null>(null);

  function run<T extends object>(task: () => Promise<ShippingActionResult<T>>, success: string, after?: (result: T) => void): void {
    setError(null);
    setField(null);
    start(async () => {
      const res = await task();
      if (res.ok) {
        toast.show({ message: success, tone: "success" });
        after?.(res);
        router.refresh();
      } else {
        setError(res.error);
        setField(res.field ?? null);
        toast.show({ message: res.error, tone: "error" });
      }
    });
  }
  return { run, pending, error, field, clearError: () => setError(null) };
}
