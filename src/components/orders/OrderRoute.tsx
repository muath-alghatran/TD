"use client";

import { useDemoRequests } from "@/lib/demo/hooks";
import { useHydrated } from "@/lib/local-store";
import { OrderPending, OrderTrackingScreen } from "./OrderTrackingScreen";
import { RequestTracking } from "./RequestTracking";

/**
 * /orders/[id]: طلب من المخزن التجريبي (حجز، مفاتيح، قطعة، تصفية، سطحة)، أو طلب قطعة محفوظ
 * على الجهاز قبل التحديث بشاشته السابقة كما هي — أو «ما وجدنا هذا الطلب». الشريط العلوي وسهم
 * رجوعه إلى «طلباتي» من الصفحة نفسها، وكل حالة هنا فيها main واحد وعنوان h1 واحد.
 */
export function OrderRoute({ id }: { id: string }) {
  const hydrated = useHydrated();
  const requests = useDemoRequests();
  if (!hydrated) return <OrderPending />;
  const request = requests.find((r) => r.id === id);
  if (request) return <RequestTracking request={request} />;
  return <OrderTrackingScreen id={id} />;
}
