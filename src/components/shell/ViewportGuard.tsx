"use client";

import { useEffect } from "react";
import { isTextEntry, viewportShift } from "@/lib/viewport-shift";

/** الرمز الذي تقرؤه الأشرطة الثابتة بخاصية translate (globals.css) */
const TOKEN = "--vv-shift";

/** يكتب الإزاحة على <html>، والصفر يزيلها فلا يبقى على العنصر أثر */
function writeShift(shift: number): void {
  const root = document.documentElement;
  if (shift !== 0) {
    root.style.setProperty(TOKEN, `${shift}px`);
    return;
  }
  root.style.removeProperty(TOKEN);
  if (root.style.length === 0) root.removeAttribute("style");
}

/**
 * حارس نافذة العرض (docs/brief-v2.1.md §3) — لا يرسم شيئاً، ويُركَّب مرة واحدة في layout.tsx.
 *
 * في سفاري من iOS 26، بعد ظهور لوحة المفاتيح ونزولها، يبقى visualViewport.offsetTop عالقاً فوق
 * الصفر، فتظهر عناصر position: fixed مرفوعة عن مكانها. الحارس يقرأ النافذة المرئية ويكتب الإزاحة
 * في ‎--vv-shift على <html> (الحساب في src/lib/viewport-shift.ts)، والأشرطة الثابتة تنزل بها.
 *
 * - على الجهاز السليم الإزاحة صفر دائماً، فلا يُكتب شيء على <html>.
 * - يُعاد الحساب داخل requestAnimationFrame، وإطار واحد معلّق على الأكثر مهما تتابعت الأحداث.
 * - تمرير الصفحة يعيد القراءة أيضاً: لو رجعت النافذة لحالها بلا حدث من visualViewport لبقي الرمز
 *   على قيمة قديمة، ونزل الشريط تحت الشاشة.
 * - متصفح بلا visualViewport، أو بلا JavaScript: الأشرطة بوضعها المعتاد.
 */
export function ViewportGuard() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let frame = 0;
    let applied = 0;

    const apply = () => {
      frame = 0;
      const shift = viewportShift({
        offsetTop: viewport.offsetTop,
        scale: viewport.scale,
        editing: isTextEntry(document.activeElement),
      });
      if (shift === applied) return;
      applied = shift;
      writeShift(shift);
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(apply);
    };

    schedule();
    viewport.addEventListener("resize", schedule);
    viewport.addEventListener("scroll", schedule);
    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", schedule);
    window.addEventListener("pageshow", schedule);
    window.addEventListener("orientationchange", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      viewport.removeEventListener("resize", schedule);
      viewport.removeEventListener("scroll", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", schedule);
      window.removeEventListener("pageshow", schedule);
      window.removeEventListener("orientationchange", schedule);
      window.removeEventListener("scroll", schedule);
      if (frame !== 0) cancelAnimationFrame(frame);
      // بلا حارس لا أحد يحدّث الرمز، فلا تبقى عليه قيمة
      if (applied !== 0) writeShift(0);
    };
  }, []);
  return null;
}
