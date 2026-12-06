"use client";

import { useEffect } from "react";

/** حلقة التركيز خارج العنصر: 2px فراغ و2px خط */
const RING = 4;

/** أقرب سلف يتمرر أفقياً ومحتواه أعرض منه */
function railOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (p.scrollWidth - p.clientWidth < 2) continue;
    const overflow = getComputedStyle(p).overflowX;
    if (overflow === "auto" || overflow === "scroll") return p;
  }
  return null;
}

/**
 * عنصر نصف ظاهر داخل شريط أفقي (عروض التصفية، طبقات المخطط، درج بطاقات القطع) لا يُدخله Chrome
 * الشاشة حين يأخذ التركيز بلوحة المفاتيح، فيبقى مقصوصاً مع حلقته. يدخل هنا كاملاً: عنصر الشريط
 * يقف على موضع التقاطه (scroll-snap-align) إن كان للشريط التقاط، وإلا عند أقرب حافة.
 */
function revealInRail(el: HTMLElement) {
  const rail = railOf(el);
  if (!rail) return;
  const box = el.getBoundingClientRect();
  const frame = rail.getBoundingClientRect();
  if (box.left >= frame.left + RING && box.right <= frame.right - RING) return;
  let item = el;
  while (item.parentElement && item.parentElement !== rail) item = item.parentElement;
  // ابن الشريط الأعرض منه (جدول عريض) لا يدخل كله: يدخل العنصر نفسه عند أقرب حافة
  const fits = item.getBoundingClientRect().width <= rail.clientWidth;
  const snap = fits && getComputedStyle(rail).scrollSnapType !== "none" ? getComputedStyle(item).scrollSnapAlign : "";
  const inline = snap.includes("center") ? "center" : snap.includes("start") ? "start" : snap.includes("end") ? "end" : "nearest";
  (fits ? item : el).scrollIntoView({ block: "nearest", inline });
}

/**
 * ما لا يُظهره المتصفح وحده حين يأخذ عنصر التركيز. لا يرسم شيئاً.
 * - حقل النص الطويل يظهر كاملاً فوق شريط الإرسال الثابت: المتصفح يُظهر سطر المؤشر فقط، فيبقى نصف
 *   الحقل تحت الشريط. scroll-padding في globals.css يحدد المسافة.
 * - العنصر الذي يأخذ التركيز بلوحة المفاتيح داخل شريط أفقي يدخل شريطه كاملاً (revealInRail).
 *   اللمس والفأرة لا يحركان الشريط: التركيز منهما ليس ‎:focus-visible‎ على الأزرار والروابط.
 */
export function FocusReveal() {
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const el = event.target;
      if (el instanceof HTMLTextAreaElement) el.scrollIntoView({ block: "nearest" });
      else if (el instanceof HTMLElement && el.matches(":focus-visible")) revealInRail(el);
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);
  return null;
}
