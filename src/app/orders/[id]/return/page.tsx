import type { Metadata } from "next";
import Link from "next/link";
import { ReturnForm } from "@/components/orders/ReturnForm";
import { returnAvailability, type OrderView } from "@/components/orders/model";
import { BackRow } from "@/components/shell/PageHead";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { toDbError } from "@/lib/db/errors";
import { sessionExecutor } from "@/lib/db/exec";
import { getMyOrder } from "@/lib/db/orders/mine";
import { getSession } from "@/lib/db/session";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "إرجاع أو بلاغ تلف",
  description: "طلب إرجاع أو بلاغ تلف أو ضمان لطلبك المسلَّم من ترست درايف، ويصدر لك إيصال برقمه ووقته.",
  noindex: true,
});

export const dynamic = "force-dynamic";

function Notice({ title, children, href, action }: { title: string; children: string; href: string; action: string }) {
  return (
    <section className="card empty" aria-labelledby="return-msg">
      <span className="tile-ic">
        <Icon name="rotateCcw" size={22} strokeWidth={1.75} />
      </span>
      <h1 id="return-msg" className="empty-title">
        {title}
      </h1>
      <p>{children}</p>
      <Link href={href} className="btn btn-secondary">
        {action}
      </Link>
    </section>
  );
}

export default async function ReturnPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orderHref = `/orders/${encodeURIComponent(id)}`;
  const session = await getSession();
  let order: OrderView | null = null;
  let failed = false;
  if (session.kind === "customer") {
    try {
      order = await getMyOrder(await sessionExecutor(), session.customer.id, id);
    } catch (error) {
      failed = true;
      console.error("[orders] تعذّرت قراءة الطلب للإرجاع", toDbError(error).code);
    }
  }
  let body;
  if (session.kind !== "customer") {
    body = (
      <Notice title="سجّل دخولك أول" href={`/login?next=${encodeURIComponent(`${orderHref}/return`)}`} action="دخول برقم الجوال">
        طلبات الإرجاع تُرسل من حسابك.
      </Notice>
    );
  } else if (failed) {
    body = (
      <Notice title="تعذّر عرض الطلب" href="/orders" action="ارجع لطلباتي">
        جرّب بعد شوي.
      </Notice>
    );
  } else if (!order) {
    body = (
      <Notice title="ما وجدنا هذا الطلب" href="/orders" action="ارجع لطلباتي">
        ما في طلب بهذا الرقم على حسابك.
      </Notice>
    );
  } else if (!returnAvailability(order).any) {
    body = (
      <Notice title="الإرجاع بعد التسليم" href={orderHref} action="ارجع للطلب">
        تقدر ترسل طلب إرجاع أو بلاغ تلف بعد ما يُسلَّم طلبك.
      </Notice>
    );
  } else {
    body = <ReturnForm order={order} />;
  }
  return (
    <>
      <TopBar back={orderHref} />
      <PageTransition>
        <BackRow label="إرجاع أو بلاغ تلف" back={orderHref} />
        <main id="main" className="screen">
          <div className="page narrow after-page">{body}</div>
        </main>
      </PageTransition>
    </>
  );
}
