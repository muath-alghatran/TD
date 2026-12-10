"use client";

import { useEffect } from "react";

/**
 * يبدّل شكل الشريط العلوي في الرئيسية: «over» والصورة تحته، و«past» حين تصل ورقة العنوان
 * (‎.hero-sheet‎) إلى حافته السفلى. الحد حافة الورقة لا حافة الصورة: الورقة تطلع فوق الصورة بقدر
 * ‎--hero-lift‎ (يختلف بين الوضعين)، وعنوانها في الليلي يبدأ من حافتها، فلا يمر نص تحت شريط شفاف.
 * يُقرأ الموضع فور التركيب (موضع تمرير مسترجع يأخذ شكله مباشرة)، ثم مرة في كل إطار مع التمرير.
 * لا يرسم شيئاً ولا يغيّر إلا السمة: الألوان والانتقال كلها في globals.css.
 */
export function TopBarHeroWatch() {
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>(".topbar[data-hero]:not(.is-demo)");
    const sheet = document.querySelector<HTMLElement>(".hero-sheet");
    if (!bar || !sheet) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const next = sheet.getBoundingClientRect().top <= bar.offsetHeight ? "past" : "over";
      if (bar.dataset.hero !== next) bar.dataset.hero = next;
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, []);
  return null;
}
