import type { Metadata } from "next";
import Link from "next/link";
import type { OrderView } from "@/components/orders/model";
import { OrderDetail } from "@/components/orders/OrderDetail";
import { BackRow } from "@/components/shell/PageHead";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { dbDriver } from "@/lib/db/driver";
import { toDbError } from "@/lib/db/errors";
import { sessionExecutor } from "@/lib/db/exec";
import { getMyOrder } from "@/lib/db/orders/mine";
import { getSession } from "@/lib/db/session";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "تتبع الطلب",
  description: "مراحل طلبك في ترست درايف من «تحت المراجعة» لين التسليم، والموعد والمبلغ بعد الاعتماد.",
  noindex: true,
});

/** من الجلسة والقاعدة، وكل طلب يقرؤه صاحبه فقط */
export const dynamic = "force-dynamic";

function Notice({ title, children, href, action }: { title: string; children: string; href: string; action: string }) {
  return (
    <>
      <BackRow label="تتبع الطلب" back="/orders" />
      <main id="main" className="screen">
        <div className="page narrow">
          <div className="card empty">
            <span className="tile-ic">
              <Icon name="package" size={22} strokeWidth={1.75} />
            </span>
            <h1 className="empty-title">{title}</h1>
            <p>{children}</p>
            <Link href={href} className="btn btn-primary">
              {action}
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}

export default async function OrderTrackingPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  const session = await getSession();
  let order: OrderView | null = null;
  let failed = false;
  if (session.kind === "customer") {
    try {
      order = await getMyOrder(await sessionExecutor(), session.customer.id, id);
    } catch (error) {
      failed = true;
      console.error("[orders] تعذّرت قراءة الطلب", toDbError(error).code);
    }
  }
  let body;
  if (session.kind !== "customer") {
    body = (
      <Notice title="سجّل دخولك أول" href={`/login?next=${encodeURIComponent(`/orders/${id}`)}`} action="دخول برقم الجوال">
        طلباتك مربوطة برقم جوالك، وتشوف تفاصيل الطلب بعد الدخول.
      </Notice>
    );
  } else if (failed) {
    body = (
      <Notice title="تعذّر عرض الطلب" href="/orders" action="ارجع لطلباتي">
        جرّب بعد شوي، وإذا استمرت المشكلة كلمنا على واتساب.
      </Notice>
    );
  } else if (order) {
    body = <OrderDetail order={order} driver={dbDriver()} />;
  } else {
    body = (
      <Notice title="ما وجدنا هذا الطلب" href="/orders" action="ارجع لطلباتي">
        ما في طلب بهذا الرقم على حسابك. افتحه من «طلباتي».
      </Notice>
    );
  }
  return (
    <>
      <TopBar back="/orders" />
      <PageTransition>{body}</PageTransition>
    </>
  );
}
