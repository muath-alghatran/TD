"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * شريط البطاقات الأفقي بـscroll-snap (docs/brief-v1.2.md §4.12) ونقاط صفحاته. النقاط زخرفية
 * (aria-hidden): عددها عدد مواضع التوقف الفعلية عند العرض الحالي، والنشطة تتبع التمرير.
 * بلا JavaScript يبقى الشريط يتمرر والنقطة الأولى نشطة. على الكمبيوتر شبكة بلا تمرير (CSS).
 */
export function OffersRail({ count, children }: { count: number; children: ReactNode }) {
  const railRef = useRef<HTMLUListElement>(null);
  const [pages, setPages] = useState(count);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    let frame = 0;

    const measure = () => {
      frame = 0;
      const items = rail.children;
      if (items.length < 2) {
        setPages(items.length);
        setActive(0);
        return;
      }
      const first = items[0] as HTMLElement;
      const second = items[1] as HTMLElement;
      // المسافة بين بداية بطاقتين متتاليتين = عرض البطاقة + الفجوة (في العربية البداية يمين)
      const step = Math.abs(first.getBoundingClientRect().right - second.getBoundingClientRect().right);
      const overflow = rail.scrollWidth - rail.clientWidth;
      if (step <= 0 || overflow <= 1) {
        setPages(1);
        setActive(0);
        return;
      }
      const total = Math.min(items.length, Math.round(overflow / step) + 1);
      // scrollLeft سالبة في الحاويات العربية
      const index = Math.min(total - 1, Math.round(Math.abs(rail.scrollLeft) / step));
      setPages(total);
      setActive(index);
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };

    schedule();
    rail.addEventListener("scroll", schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(rail);
    return () => {
      rail.removeEventListener("scroll", schedule);
      observer.disconnect();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [count]);

  return (
    <>
      <ul ref={railRef} className="pkg-rail">
        {children}
      </ul>
      {pages > 1 && (
        <div className="rail-dots" aria-hidden="true">
          {Array.from({ length: pages }, (_, i) => (
            <i key={i} className={i === active ? "on" : undefined} />
          ))}
        </div>
      )}
    </>
  );
}
