"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, type ReactNode } from "react";

/**
 * قائمة منبثقة على details/summary (نفس نمط UserMenu في الموقع): تعمل بلوحة المفاتيح، وتنغلق بالضغط
 * خارجها أو بـ Escape (والتركيز يرجع لزرها) أو بالانتقال لصفحة ثانية. للجرس وقائمة المستخدم وقائمة
 * العروض في الجداول.
 *
 *   <Popover label="التنبيهات" summary={<AdminIcon name="bell" />} summaryClassName="icon-btn">
 *     {(close) => <button onClick={close}>…</button>}
 *   </Popover>
 *
 * - label: اسم الزر لقارئ الشاشة حين يكون أيقونة (يغلب نصه).
 * - align: طرف القائمة: end (الافتراضي، يسار الشاشة في RTL) أو start.
 * - children: محتوى، أو دالة تأخذ close لإغلاق القائمة بعد اختيار.
 */
export function Popover({
  summary,
  label,
  summaryClassName,
  className,
  panelClassName,
  align = "end",
  children,
}: {
  summary: ReactNode;
  label?: string;
  summaryClassName?: string;
  className?: string;
  panelClassName?: string;
  align?: "start" | "end";
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const id = useId();
  const pathname = usePathname();

  // بالمعرّف لا بالمرجع: تُمرَّر للمحتوى وقت الرسم وتُنادى بعده عند الاختيار
  const close = useCallback(() => {
    const menu = document.getElementById(id);
    if (menu instanceof HTMLDetailsElement) menu.open = false;
  }, [id]);

  useEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    menu.open = false;
    function onDown(e: PointerEvent) {
      if (menu && menu.open && !menu.contains(e.target as Node)) menu.open = false;
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && menu?.open) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [pathname]);

  return (
    <details ref={ref} id={id} className={className ? `adm-pop ${className}` : "adm-pop"}>
      <summary className={summaryClassName} aria-label={label}>
        {summary}
      </summary>
      <div className={`adm-pop-panel is-${align}${panelClassName ? ` ${panelClassName}` : ""}`}>
        {typeof children === "function" ? children(close) : children}
      </div>
    </details>
  );
}
