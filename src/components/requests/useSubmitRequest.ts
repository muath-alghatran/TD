"use client";

import { useCallback, useRef, useState } from "react";
import { useLoginGate } from "@/components/auth/LoginDialog";
import { refreshCustomer } from "@/components/auth/session-client";
import { submitRequest } from "@/lib/actions/requests";
import type { RequestDraft, SentRequest } from "@/lib/validation/requests";

/** معرّف إرسال جديد: نفس المعرّف يرجع نفس الطلب، فالضغطة الثانية أو إعادة المحاولة لا تُنشئ طلباً ثانياً */
export function newIdempotencyKey(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return `req-${crypto.randomUUID()}`;
  } catch {
    // سياق غير آمن: الرجوع للبديل
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

const NETWORK_ERROR = "تعذّر الاتصال، جرّب مرة ثانية.";

/**
 * إرسال طلب من الصفحة (برومت v3.0 §4.3 والملحق ب 5.2): «أرسل» يطلب الدخول أولاً (نافذة الدخول فوق
 * النموذج نفسه)، ثم يرسل بمعرّف فريد من المتصفح وحالة «جارٍ الإرسال» — الضغطة الثانية أثناء الإرسال لا
 * تُحسب، وإعادة المحاولة بالمحتوى نفسه بعد خطأ شبكة ترجع الطلب نفسه. المعرّف مربوط بمحتوى الطلب: يتجدد
 * إذا عدّل العميل طلبه قبل إعادة الإرسال (فلا يرجع له طلب قديم بمحتوى غير ما يراه)، وبعد نجاح الإرسال.
 *
 * submit(build, onSent): build يبني المدخل لحظة الإرسال (أو null فلا يُرسل شيء)، وonSent يستلم الطلب.
 */
export function useSubmitRequest() {
  const { requireLogin, dialog } = useLoginGate();
  const keyRef = useRef<{ key: string; body: string } | null>(null);
  const busyRef = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(
    (build: () => RequestDraft | null, onSent: (request: SentRequest) => void) => {
      if (busyRef.current) return;
      setError(null);
      requireLogin(async () => {
        if (busyRef.current) return;
        const draft = build();
        if (!draft) return;
        busyRef.current = true;
        setSending(true);
        const body = JSON.stringify(draft);
        if (keyRef.current?.body !== body) keyRef.current = { key: newIdempotencyKey(), body };
        try {
          const result = await submitRequest({ ...draft, idempotency_key: keyRef.current.key });
          if (result.ok) {
            // الطلب أُنشئ: الإرسال التالي من الصفحة نفسها («طلب ثاني») طلب جديد بمعرّف جديد
            keyRef.current = null;
            onSent(result.request);
            return;
          }
          setError(result.error);
          // الجلسة انتهت في الخادم: المخزن يتحدث، والضغطة التالية تفتح الدخول
          if (result.code === "not_authenticated") void refreshCustomer();
        } catch {
          setError(NETWORK_ERROR);
        } finally {
          busyRef.current = false;
          setSending(false);
        }
      });
    },
    [requireLogin],
  );

  /** بداية جديدة من الصفحة نفسها (مثل «اطلب طقم لسيارة ثانية»): معرّف جديد ومسح الخطأ */
  const reset = useCallback(() => {
    keyRef.current = null;
    setError(null);
  }, []);

  return { submit, sending, error, dialog, reset };
}
