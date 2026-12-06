"use client";

import { useEffect } from "react";

/**
 * رابط عميق ‎/symptoms#<رقم العرَض>‎ يفتح ذلك العرَض (تحسين تدريجي: بلا JavaScript يبقى العرَض
 * مغلقاً وسطره ظاهراً عند موضع الرابط).
 */
export function SymptomHashOpener() {
  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const target = document.getElementById(id);
      if (target instanceof HTMLDetailsElement && target.classList.contains("sym-item")) {
        target.open = true;
        target.scrollIntoView({ block: "start" });
      }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}
