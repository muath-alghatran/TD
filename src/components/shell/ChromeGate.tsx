"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** صفحات بلا رأس الموقع وفوتره: لوحة التحكم ولوحة المنجز ودليل التصميم */
const BARE = ["/admin", "/progress", "/styleguide"];

/**
 * also: مسارات إضافية تُخفي ما بداخلها — لوحة التعريف في الفوتر تختفي في /about لأن الصفحة
 * نفسها تعرضها.
 */
export function ChromeGate({ children, also = [] }: { children: ReactNode; also?: readonly string[] }) {
  const pathname = usePathname();
  if ([...BARE, ...also].some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;
  return <>{children}</>;
}
