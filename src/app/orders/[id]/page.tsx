import type { Metadata } from "next";
import { OrderRoute } from "@/components/orders/OrderRoute";

export const metadata: Metadata = { title: "تتبع الطلب", robots: { index: false, follow: false } };

export default async function OrderTrackingPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  return <OrderRoute id={id} />;
}
