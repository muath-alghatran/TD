import type { Metadata } from "next";
import { CertificateTeaser } from "@/components/orders/CertificateTeaser";
import { OrdersScreen } from "@/components/orders/OrdersScreen";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { TabBar } from "@/components/shell/TabBar";
import { TabHead } from "@/components/shell/TabHead";

export const metadata: Metadata = {
  title: "طلباتي",
  description: "كل طلباتك في ترست درايف بحالاتها ومراحلها: الحجز والمفاتيح والقطع والتصفية والسطحة.",
  robots: { index: false, follow: true },
};

export default function OrdersPage() {
  return (
    <>
      <DemoBanner>حالات الطلبات تتحدث من لوحة التحكم التجريبية</DemoBanner>
      <main className="screen has-tabbar">
        <TabHead title="طلباتي">كل طلباتك بوعودها المحسوبة في مكان واحد، من «تحت المراجعة» لين التسليم.</TabHead>
        <div className="page narrow">
          <OrdersScreen />
          <CertificateTeaser />
        </div>
      </main>
      <TabBar />
    </>
  );
}
