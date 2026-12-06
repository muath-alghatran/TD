"use client";

import { useEffect } from "react";

/** الرابط التالف (مثل ‎#%zz‎) لا يُسقط الصفحة: يُقرأ كما هو فلا يطابق عرَضاً */
function hashId(): string {
  const raw = window.location.hash.slice(1);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * رابط عميق ‎/symptoms#<رقم العرَض>‎ يفتح ذلك العرَض، والعرَض المفتوح يُكتب في الرابط — فالرجوع من
 * صفحة الحجز يرجّع العميل لعرَضه مفتوحاً. تحسين تدريجي: بلا JavaScript يبقى العرَض مغلقاً وسطره
 * ظاهراً عند موضع الرابط.
 */
export function SymptomHashOpener() {
  useEffect(() => {
    const open = () => {
      const id = hashId();
      if (!id) return;
      const target = document.getElementById(id);
      if (target instanceof HTMLDetailsElement && target.classList.contains("sym-item")) {
        target.open = true;
        target.scrollIntoView({ block: "start" });
      }
    };
    // toggle لا يصعد في الشجرة، فيُلتقط في مرحلة الالتقاط
    const sync = (event: Event) => {
      const item = event.target;
      if (!(item instanceof HTMLDetailsElement) || !item.classList.contains("sym-item")) return;
      const { pathname, search } = window.location;
      if (item.open) {
        if (hashId() !== item.id) window.history.replaceState(null, "", `${pathname}${search}#${item.id}`);
      } else if (hashId() === item.id) {
        window.history.replaceState(null, "", `${pathname}${search}`);
      }
    };
    open();
    window.addEventListener("hashchange", open);
    document.addEventListener("toggle", sync, true);
    return () => {
      window.removeEventListener("hashchange", open);
      document.removeEventListener("toggle", sync, true);
    };
  }, []);
  return null;
}
