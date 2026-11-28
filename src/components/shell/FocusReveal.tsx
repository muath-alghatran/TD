"use client";

import { useEffect } from "react";

/**
 * حقل النص الطويل يظهر كاملاً فوق شريط الإرسال الثابت حين يأخذ التركيز: المتصفح وحده يُظهر سطر
 * المؤشر فقط، فيبقى نصف الحقل تحت الشريط. scroll-padding في globals.css يحدد المسافة. لا يرسم شيئاً.
 */
export function FocusReveal() {
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof HTMLTextAreaElement) event.target.scrollIntoView({ block: "nearest" });
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);
  return null;
}
