"use client";

import Link from "next/link";
import { useEffect, useMemo, type ReactNode } from "react";
import { CertificateDocument } from "@/components/certificate/CertificateDocument";
import { ActionBar } from "@/components/shell/ActionBar";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { BackRow } from "@/components/shell/PageHead";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { toDocumentView, todayIso, verifyPath } from "@/lib/certificate-schema";
import type { DocumentContext } from "@/lib/data/documents";
import { ensureDocument, findDocumentByRequest, hasDocument } from "@/lib/demo/documents";
import { useDemoDocuments } from "@/lib/demo/document-hooks";
import { useDemoRequests, useDemoUser } from "@/lib/demo/hooks";
import { useHydrated } from "@/lib/local-store";
import "@/components/certificate/document.css";

/**
 * إطار كل حالات الصفحة: سهم الرجوع يتبع الحالة، فالشريط العلوي يُرسم هنا لا في الصفحة — وهو
 * خارج PageTransition، فلا يتحرك مع محتواها.
 */
function DocumentFrame({ back, meta, children }: { back: string; meta?: string; children: ReactNode }) {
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

/** حالة بلا وثيقة: رسالة واضحة وطريق رجوع */
function DocumentNotice({ title, backHref, action, children }: { title: string; backHref: string; action: ReactNode; children: ReactNode }) {
  return (
    <DocumentFrame back={backHref}>
      <main id="main" className="screen">
        <div className="page narrow">
          <div className="card empty doc-notice">
            <span className="box-ic">
              <Icon name="scrollText" size={24} />
            </span>
            <h1 className="t-disp doc-notice-title">{title}</h1>
            <p>{children}</p>
            {action}
          </div>
        </div>
      </main>
    </DocumentFrame>
  );
}

function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="btn btn-secondary">
      {children}
    </Link>
  );
}

/**
 * /orders/[id]/document: وثيقة صيانة الطلب المسلَّم بمقاس A4 وتنسيق طباعة. يراها صاحب الطلب الداخل
 * فقط (ومن لوحة التحكم التجريبية بعرض المشرف)، وكل حالة أخرى رسالة واضحة وطريق رجوع. الوثيقة من
 * المخزن التجريبي: تتولد عند «تم التسليم»، وتُستكمل هنا احتياطاً لما سُلّم قبل هذه النسخة.
 * كل حالة فيها main واحد وعنوان h1 واحد.
 */
export function DocumentRoute({ id, context, adminView = false }: { id: string; context: DocumentContext; adminView?: boolean }) {
  const hydrated = useHydrated();
  const user = useDemoUser();
  const requests = useDemoRequests();
  const documents = useDemoDocuments();

  const request = requests.find((r) => r.id === id) ?? null;
  const allowed = request !== null && (adminView || (user !== null && request.customer_phone === user.phone));
  const eligible = allowed && hasDocument(request);
  const row = eligible ? findDocumentByRequest(documents, id) : null;

  useEffect(() => {
    if (eligible && request && !row) ensureDocument(request, context);
  }, [eligible, request, row, context]);

  const data = useMemo(
    () => (row ? toDocumentView(row, todayIso(), { siteUrl: window.location.origin, pendingLine: context.pendingLine }) : null),
    [row, context.pendingLine],
  );

  const requestHref = adminView ? "/admin" : `/orders/${encodeURIComponent(id)}`;

  if (!hydrated) {
    return (
      <DocumentNotice title="نحمّل وثيقتك" backHref="/orders" action={<BackLink href="/orders">طلباتي</BackLink>}>
        الوثيقة محفوظة مع طلبك على هذا الجهاز، وتظهر هنا بعد تحميل الصفحة.
      </DocumentNotice>
    );
  }
  if (!adminView && !user) {
    return (
      <DocumentNotice
        title="سجّل دخولك أول"
        backHref="/orders"
        action={
          <Link href={`/login?next=${encodeURIComponent(`/orders/${id}/document`)}`} className="btn btn-primary">
            <Icon name="user" size={18} />
            سجّل دخولك
          </Link>
        }
      >
        وثيقة الصيانة يشوفها صاحب الطلب بعد الدخول برقم جواله.
      </DocumentNotice>
    );
  }
  if (!request || !allowed) {
    return (
      <DocumentNotice title="ما وجدنا هذه الوثيقة" backHref="/orders" action={<BackLink href="/orders">ارجع لطلباتي</BackLink>}>
        ما في طلب بهذا الرقم على حسابك. افتح الوثيقة من صفحة الطلب المسلَّم في «طلباتي».
      </DocumentNotice>
    );
  }
  if (request.kind === "tow") {
    return (
      <DocumentNotice title="طلب السطحة ما له وثيقة" backHref={requestHref} action={<BackLink href={requestHref}>ارجع للطلب</BackLink>}>
        وثيقة الصيانة تصدر لشغل الصيانة في المركز، والسطحة نقل للسيارة فقط.
      </DocumentNotice>
    );
  }
  if (request.stage !== "delivered") {
    return (
      <DocumentNotice title="الوثيقة تصدر مع التسليم" backHref={requestHref} action={<BackLink href={requestHref}>تابع طلبك</BackLink>}>
        {request.stage === "cancelled"
          ? "هذا الطلب ملغي، فما صدرت له وثيقة صيانة."
          : "أول ما نسلّمك سيارتك تلقى وثيقة الصيانة هنا: الخدمات المنفذة، والقطع المركبة، والكشفية، والضمان."}
      </DocumentNotice>
    );
  }
  if (!row || !data) {
    return (
      <DocumentNotice title="نجهّز وثيقتك" backHref={requestHref} action={<BackLink href={requestHref}>ارجع للطلب</BackLink>}>
        لحظة ونعرضها لك.
      </DocumentNotice>
    );
  }

  // رقم الوثيقة مطبوع بجانب عنوانها داخل الوثيقة نفسها، فلا يُكرر فوقها تحت 1024
  return (
    <DocumentFrame back={requestHref} meta={row.number}>
      <DemoBanner>{adminView ? "عرض المشرف من لوحة التحكم. الوثيقة ببيانات مثال" : "الوثيقة ببيانات مثال حتى تُربط لوحة التحكم"}</DemoBanner>
      <main id="main" className="screen has-actionbar">
        <div className="page cert-page">
          <p className="lead-note doc-hint">
            «حمّل PDF» يفتح نافذة الطباعة بمقاس A4، ومنها تختار «حفظ بتنسيق PDF». إرسال الوثيقة لك على واتساب مع التسليم يجي مع لوحة التحكم.
          </p>
          <CertificateDocument data={data} />
        </div>
      </main>
      <ActionBar>
        <button type="button" className="btn btn-primary btn-lg" onClick={() => window.print()}>
          <Icon name="download" size={20} />
          حمّل PDF
        </button>
        <Link href={verifyPath(row.token)} className="btn btn-secondary btn-lg">
          <Icon name="qrCode" size={20} />
          صفحة التحقق
        </Link>
      </ActionBar>
    </DocumentFrame>
  );
}
