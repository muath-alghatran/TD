import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { CertificateDocument } from "@/components/certificate/CertificateDocument";
import { ShareSampleButton } from "@/components/certificate/ShareSampleButton";
import { ActionBar } from "@/components/shell/ActionBar";
import { AppBar } from "@/components/shell/AppBar";
import { Icon } from "@/components/ui/Icon";
import { SAMPLE_CERTIFICATE, SAMPLE_PDF_PATH, SITE_URL } from "@/lib/certificate-sample";
import { PageTransition } from "@/components/shell/PageTransition";

export async function generateMetadata({ searchParams }: PageProps<"/certificate/sample">): Promise<Metadata> {
  const { print } = await searchParams;
  return pageMetadata({
    title: "نموذج الكشفية",
    description: "نموذج الكشفية من ترست درايف: تقرير فحص الكهرباء بقراءات قبل الشغل وبعده، والقطع المركبة بجودتها، والضمان، ويتحقق منها المشتري برمز QR.",
    path: "/certificate/sample",
    // نسخة الطباعة لتوليد الـPDF فقط
    noindex: print === "1",
  });
}

/**
 * نموذج الكشفية (تقرير فحص الكهرباء قبل وبعد) — بيانات ثابتة موسومة بأنها نموذج.
 * ‎?print=1‎ يعرض القالب وحده للطباعة: منه يولّد npm run certificate:sample ملف الـPDF.
 */
export default async function CertificateSamplePage({ searchParams }: PageProps<"/certificate/sample">) {
  const { print } = await searchParams;
  if (print === "1") {
    return (
      <main id="main" className="cert-print">
        <CertificateDocument data={SAMPLE_CERTIFICATE} />
      </main>
    );
  }

  return (
    <PageTransition>
      <AppBar title="الكشفية" backHref="/orders" titleAs="div" />
      <main id="main" className="screen has-actionbar">
        <div className="page cert-page">
          <p className="lead-note" style={{ marginTop: 20, marginBottom: 16 }}>
            هكذا تبدو الكشفية اللي تستلمها مع سيارتك: القطع المركبة بجودتها، وقراءات فحص الكهرباء قبل الشغل وبعده،
            والضمان. ويتحقق منها من يشتري سيارتك برمز QR.
          </p>
          <CertificateDocument data={SAMPLE_CERTIFICATE} />
        </div>
      </main>
      <ActionBar>
        <a href={SAMPLE_PDF_PATH} download="td-certificate-sample.pdf" className="btn btn-primary btn-lg">
          <Icon name="scrollText" size={20} />
          حمّل النموذج PDF
        </a>
        <ShareSampleButton pdfPath={SAMPLE_PDF_PATH} pageUrl={`${SITE_URL}/certificate/sample`} />
      </ActionBar>
    </PageTransition>
  );
}
