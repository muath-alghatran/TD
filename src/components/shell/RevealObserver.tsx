"use client";

import { useEffect } from "react";

/**
 * ظهور الأقسام مع التمرير (docs/brief-v1.2.md §6): كل عنصر عليه data-reveal يظهر مرة واحدة حين
 * يدخل الشاشة — صعود 12px وتلاشٍ، وبطاقات الشبكة (data-reveal="grid") متتابعة 60ms. الشكل في
 * globals.css (.will-reveal و .is-in)، ومع تقليل الحركة يبقى التلاشي فقط.
 *
 * لا يُخفى شيء قبل أن يعمل هذا المكوّن: هو الذي يخفي ما تحت الشاشة فقط ثم يظهره، فالمحتوى
 * يبقى ظاهراً إذا تعطّل JavaScript، وما في أول الشاشة لا يومض.
 */
/** أطول ظهور: 400ms + تتابع سبع بطاقات × 60ms، وهامش */
const REVEAL_DONE_MS = 1000;

export function RevealObserver() {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const fold = window.innerHeight * 0.95;
    const pending = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]")).filter(
      (el) => el.getBoundingClientRect().top > fold,
    );
    if (pending.length === 0) return;
    for (const el of pending) el.classList.add("will-reveal");
    const timers: number[] = [];

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target;
          el.classList.add("is-in");
          observer.unobserve(el);
          // بعد انتهاء الظهور يرجع العنصر لحاله، فلا يتداخل انتقاله مع حركة المرور والضغط
          timers.push(window.setTimeout(() => el.classList.remove("will-reveal", "is-in"), REVEAL_DONE_MS));
        }
      },
      { threshold: 0, rootMargin: "0px 0px -8% 0px" },
    );
    for (const el of pending) observer.observe(el);
    return () => {
      observer.disconnect();
      timers.forEach((t) => window.clearTimeout(t));
      // عند مغادرة الصفحة قبل الظهور: لا يبقى شيء مخفياً
      for (const el of pending) el.classList.remove("will-reveal", "is-in");
    };
  }, []);
  return null;
}
