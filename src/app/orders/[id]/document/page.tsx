import type { Metadata } from "next";
import Link from "next/link";
import { CertificateDocument } from "@/components/certificate/CertificateDocument";
import { DocumentActions } from "@/components/orders/DocumentActions";
import { hasDocumentKind } from "@/components/orders/model";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { BackRow } from "@/components/shell/PageHead";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { documentView, linkDocumentPhotos, todayIso, verifyPath } from "@/lib/data";
import { isTrial } from "@/lib/db/driver";
import { toDbError } from "@/lib/db/errors";
import { sessionExecutor } from "@/lib/db/exec";
import { documentRowOf, getMyDocumentRow } from "@/lib/db/orders/mine";
import { getSession } from "@/lib/db/session";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "وثيقة الصيانة",
  description: "وثيقة صيانة سيارتك من ترست درايف: الخدمات المنفذة، والقطع المركبة بجودتها، والكشفية، والضمان، ورمز التحقق.",
  noindex: true,
});

/** من الجلسة والقاعدة: يراها صاحب الطلب فقط */
export const dynamic = "force-dynamic";

function Frame({ back, meta, children }: { back: string; meta?: string; children: React.ReactNode }) {
  return (
    <>
      <TopBar back={back} />
      <PageTransition>
        <BackRow label="وثيقة الصيانة" back={back} meta={meta} />
        {children}
      </PageTransition>
    </>
  );
}

/** حالة بلا وثيقة: رسالة واضحة وطريق رجوع (main واحد وh1 واحد) */
function Notice({ title, back, action, href, children }: { title: string; back: string; action: string; href: string; children: string }) {
  return (
    <Frame back={back}>
      <main id="main" className="screen">
        <div className="page narrow">
          <div className="card empty doc-notice">
            <span className="box-ic">
              <Icon name="scrollText" size={24} />
            </span>
            <h1 className="t-disp doc-notice-title">{title}</h1>
            <p>{children}</p>
            <Link href={href} className="btn btn-secondary">
              {action}
            </Link>
          </div>
        </div>
      </main>
    </Frame>
  );
}

/**
 * /orders/[id]/document: وثيقة صيانة الطلب المسلَّم بمقاس A4 (القرار 12): لما عُمل في المركز فقط، من القاعدة
 * بالكشفية بجزأيها. يراها صاحب الطلب بجلسته (RLS)، وطلب القطعة المشحونة أو المستلمة والسطحة بلا وثيقة.
 */
export default async function OrderDocumentPage({ params }: PageProps<"/orders/[id]/document">) {
  const { id } = await params;
  const orderHref = `/orders/${encodeURIComponent(id)}`;
  const session = await getSession();
  if (session.kind !== "customer") {
    return (
      <Notice title="سجّل دخولك أول" back="/orders" action="سجّل دخولك" href={`/login?next=${encodeURIComponent(`/orders/${id}/document`)}`}>
        وثيقة الصيانة يشوفها صاحب الطلب بعد الدخول برقم جواله.
      </Notice>
    );
  }
  let found;
  try {
    found = await getMyDocumentRow(await sessionExecutor(), session.customer.id, id);
  } catch (error) {
    console.error("[orders] تعذّرت قراءة الوثيقة", toDbError(error).code);
    return (
      <Notice title="تعذّر عرض الوثيقة" back={orderHref} action="ارجع للطلب" href={orderHref}>
        جرّب بعد شوي، وإذا استمرت المشكلة كلمنا على واتساب.
      </Notice>
    );
  }
  if (!found) {
    return (
      <Notice title="ما وجدنا هذه الوثيقة" back="/orders" action="ارجع لطلباتي" href="/orders">
        ما في طلب بهذا الرقم على حسابك. افتح الوثيقة من صفحة الطلب المسلَّم في «طلباتي».
      </Notice>
    );
  }
  if (!hasDocumentKind(found)) {
    return (
      <Notice title={found.kind === "tow" ? "طلب السطحة ما له وثيقة" : "طلب القطعة ما له وثيقة صيانة"} back={orderHref} action="ارجع للطلب" href={orderHref}>
        {found.kind === "tow"
          ? "وثيقة الصيانة تصدر لشغل الصيانة في المركز، والسطحة نقل للسيارة فقط."
          : "وثيقة الصيانة تصدر لما نركّبه في المركز. القطعة المشحونة أو المستلمة تجي بفاتورة فيها ضمان كل قطعة."}
      </Notice>
    );
  }
  if (found.stage !== "delivered" || !found.row) {
    return (
      <Notice title="الوثيقة تصدر مع التسليم" back={orderHref} action="تابع طلبك" href={orderHref}>
        {found.stage === "cancelled" ? "هذا الطلب ملغي، فما صدرت له وثيقة صيانة." : "أول ما نسلّمك سيارتك تلقى وثيقة الصيانة هنا: الخدمات المنفذة، والقطع المركبة، والكشفية، والضمان."}
      </Notice>
    );
  }

  const row = await linkDocumentPhotos(documentRowOf(found.row, isTrial()));
  const data = documentView(row, todayIso());
  // رقم الوثيقة مطبوع بجانب عنوانها داخل الوثيقة نفسها، فلا يُكرر فوقها تحت 1024
  return (
    <Frame back={orderHref} meta={row.number}>
      <DemoBanner>{row.sample ? "الوثيقة ببيانات مثال" : "بيئة تجربة: الوثيقة للتجربة فقط"}</DemoBanner>
      <main id="main" className="screen has-actionbar">
        <div className="page cert-page">
          <p className="lead-note doc-hint">«اطبع A4» يفتح نافذة الطباعة بمقاس A4، ومنها تختار «حفظ بتنسيق PDF». ورمز QR في الوثيقة يفتح صفحة التحقق منها.</p>
          <CertificateDocument data={data} />
        </div>
      </main>
      <DocumentActions verifyHref={verifyPath(row.token)} />
    </Frame>
  );
}
