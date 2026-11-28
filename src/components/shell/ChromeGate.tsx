"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** صفحات بلا رأس الموقع وفوتره: لوحة التحكم ولوحة المنجز ودليل التصميم */
const BARE = ["/admin", "/progress", "/styleguide"];

export function ChromeGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (BARE.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;
  return <>{children}</>;
}
