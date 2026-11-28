import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { VerifyView } from "@/components/certificate/VerifyView";
import { AppBar } from "@/components/shell/AppBar";
import { SAMPLE_CERTIFICATE } from "@/lib/certificate-sample";
import { PageTransition } from "@/components/shell/PageTransition";

export const metadata: Metadata = pageMetadata({
  title: "التحقق من الكشفية: نموذج",
  description: "صفحة توضيحية لما يراه المشتري حين يمسح رمز الكشفية: القطع المركبة بجودتها، والضمان.",
  noindex: true,
});

/** صفحة التحقق التوضيحية — ما يفتحه رمز QR في نموذج الكشفية. الحقيقية ‎/verify/[token]‎ لاحقاً */
export default function VerifySamplePage() {
  return (
    <PageTransition>
      <AppBar title="التحقق من الكشفية" titleAs="div" />
      <main id="main" className="screen">
        <div className="page verify-page">
          <VerifyView data={SAMPLE_CERTIFICATE} status="valid" />
        </div>
      </main>
    </PageTransition>
  );
}
