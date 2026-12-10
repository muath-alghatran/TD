import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { CertificateTeaser } from "@/components/orders/CertificateTeaser";
import { OrdersScreen } from "@/components/orders/OrdersScreen";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { TabBar } from "@/components/shell/TabBar";
import { TabHead } from "@/components/shell/TabHead";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";

export const metadata: Metadata = pageMetadata({
  title: "طلباتي",
  description: "كل طلباتك في ترست درايف بحالاتها ومراحلها: الحجز والمفاتيح والقطع والتصفية والسطحة.",
  path: "/orders",
  noindex: true,
});

export default function OrdersPage() {
  return (
    <>
      <TopBar />
      <PageTransition>
        <DemoBanner>حالات الطلبات تتحدث من لوحة التحكم التجريبية</DemoBanner>
        <main id="main" className="screen has-tabbar">
          <TabHead title="طلباتي">كل طلباتك بوعودها المحسوبة في مكان واحد، من «تحت المراجعة» لين التسليم.</TabHead>
          <div className="page narrow">
            <OrdersScreen />
            <CertificateTeaser />
          </div>
        </main>
      </PageTransition>
      <TabBar />
    </>
  );
}
