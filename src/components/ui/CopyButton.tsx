"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";

/** نسخ بلا واجهة الحافظة الحديثة (سياق غير آمن أو متصفح قديم) */
function legacyCopy(text: string): boolean {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

/**
 * زر «نسخ»: ينسخ القيمة ويصير «تم النسخ» لثانيتين ثم يرجع (docs/brief-v1.2.md §4.13).
 * `what` يكمل الاسم لقارئ الشاشة («نسخ الرقم الوطني الموحد») دون أن يظهر.
 */
export function CopyButton({ value, what, className = "copy-btn" }: { value: string; what: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      ok = legacyCopy(value);
    }
    if (!ok) return;
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button type="button" className={className} onClick={copy}>
      <Icon name={copied ? "check" : "copy"} size={18} strokeWidth={1.75} />
      <span aria-live="polite">{copied ? "تم النسخ" : "نسخ"}</span>
      <span className="sr-only"> {what}</span>
    </button>
  );
}
