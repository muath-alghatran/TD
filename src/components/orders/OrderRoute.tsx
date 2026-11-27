"use client";

import { AppBar } from "@/components/shell/AppBar";
import { useDemoRequests } from "@/lib/demo/hooks";
import { useHydrated } from "@/lib/local-store";
import { OrderTrackingScreen } from "./OrderTrackingScreen";
import { RequestTracking } from "./RequestTracking";

/**
 * /orders/[id]: طلب من المخزن التجريبي (حجز، مفاتيح، قطعة، تصفية، سطحة)، أو طلب قطعة محفوظ
 * على الجهاز قبل التحديث بشاشته السابقة كما هي — أو «ما وجدنا هذا الطلب».
 */
export function OrderRoute({ id }: { id: string }) {
  const hydrated = useHydrated();
  const requests = useDemoRequests();
  if (!hydrated) return <AppBar title="تتبع الطلب" backHref="/orders" />;
  const request = requests.find((r) => r.id === id);
  if (request) return <RequestTracking request={request} />;
  return <OrderTrackingScreen id={id} />;
}
