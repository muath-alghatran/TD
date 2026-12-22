"use client";

import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { usePathname } from "next/navigation";
import { scrubAnalyticsEvent } from "@/lib/analytics-path";

/**
 * Vercel Web Analytics وSpeed Insights (برومت v3.0 §4.7): قياس بلا كوكيز ولا بيانات شخصية، وروابط
 * الفاتورة والتحقق والتقييم والطلب تُنظَّف من رموزها قبل الإرسال (src/lib/analytics-path.ts).
 * لا يُحمَّل في اللوحة: السطح المنفصل لا يُرسم فيه أصلاً (layout.tsx)، وفي السطحين معاً يمنعه المسار /admin.
 */
export function WebMetrics() {
  const pathname = usePathname();
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  return (
    <>
      <Analytics beforeSend={scrubAnalyticsEvent} />
      <SpeedInsights beforeSend={scrubAnalyticsEvent} />
    </>
  );
}
