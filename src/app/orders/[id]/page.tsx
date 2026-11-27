import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { OrderRoute } from "@/components/orders/OrderRoute";

export const metadata: Metadata = pageMetadata({
  title: "تتبع الطلب",
  description: "مراحل طلبك في ترست درايف من «تحت المراجعة» لين التسليم، والموعد والمبلغ بعد الاعتماد.",
  noindex: true,
});

export default async function OrderTrackingPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  return <OrderRoute id={id} />;
}
