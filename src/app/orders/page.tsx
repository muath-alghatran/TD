import type { Metadata } from "next";
import Link from "next/link";
import type { OrderSummary } from "@/components/orders/model";
import { CertificateTeaser } from "@/components/orders/CertificateTeaser";
import { OrdersList } from "@/components/orders/OrdersList";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { PageTransition } from "@/components/shell/PageTransition";
import { TabBar } from "@/components/shell/TabBar";
import { TabHead } from "@/components/shell/TabHead";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { dbDriver } from "@/lib/db/driver";
import { sessionExecutor } from "@/lib/db/exec";
import { listMyOrders } from "@/lib/db/orders/mine";
import { getSession } from "@/lib/db/session";
import { toDbError } from "@/lib/db/errors";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "طلباتي",
  description: "كل طلباتك في ترست درايف بحالاتها ومراحلها: الحجز والمفاتيح والقطع والتصفية والسطحة.",
  path: "/orders",
  noindex: true,
});

/** من الجلسة والقاعدة: كل طلب يقرؤه صاحبه فقط (RLS) */
export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const session = await getSession();
  let orders: OrderSummary[] | null = null;
  if (session.kind === "customer") {
    try {
      orders = await listMyOrders(await sessionExecutor(), session.customer.id);
    } catch (error) {
      console.error("[orders] تعذّرت قراءة الطلبات", toDbError(error).code);
    }
  }
  let content;
  if (session.kind !== "customer") {
    content = (
      <div className="card empty" style={{ marginTop: 20 }}>
        <span className="tile-ic">
          <Icon name="user" size={22} strokeWidth={1.75} />
        </span>
        <h2 className="empty-title">سجّل دخولك وتشوف طلباتك</h2>
        <p>طلباتك مربوطة برقم جوالك، وتتابع كل طلب هنا من «تحت المراجعة» لين التسليم.</p>
        <Link href={`/login?next=${encodeURIComponent("/orders")}`} className="btn btn-primary btn-lg">
          دخول برقم الجوال
          <Icon name="chevronLeft" size={18} strokeWidth={2} />
        </Link>
      </div>
    );
  } else if (orders) {
    content = <OrdersList orders={orders} driver={dbDriver()} customer={{ name: session.customer.name ?? "", phone: session.customer.phone ?? "" }} />;
  } else {
    content = (
      <div className="card empty" style={{ marginTop: 20 }} role="alert">
        <h2 className="empty-title">تعذّر عرض طلباتك</h2>
        <p>جرّب بعد شوي، وإذا استمرت المشكلة كلمنا على واتساب.</p>
      </div>
    );
  }

  return (
    <>
      <TopBar />
      <PageTransition>
        <DemoBanner>حالات الطلبات تتحدث من لوحة التحكم</DemoBanner>
        <main id="main" className="screen has-tabbar">
          <TabHead title="طلباتي">كل طلباتك بوعودها المحسوبة في مكان واحد، من «تحت المراجعة» لين التسليم.</TabHead>
          <div className="page narrow">
            {content}
            <CertificateTeaser />
          </div>
        </main>
      </PageTransition>
      <TabBar />
    </>
  );
}
