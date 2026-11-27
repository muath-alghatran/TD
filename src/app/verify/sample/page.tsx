import type { Metadata } from "next";
import { VerifyView } from "@/components/certificate/VerifyView";
import { AppBar } from "@/components/shell/AppBar";
import { SAMPLE_CERTIFICATE } from "@/lib/certificate-sample";

export const metadata: Metadata = {
  title: "التحقق من الكشفية — نموذج",
  robots: { index: false, follow: false },
};

/** صفحة التحقق التوضيحية — ما يفتحه رمز QR في نموذج الكشفية. الحقيقية ‎/verify/[token]‎ لاحقاً */
export default function VerifySamplePage() {
  return (
    <>
      <AppBar title="التحقق من الكشفية" titleAs="div" />
      <main className="screen">
        <div className="page verify-page">
          <VerifyView data={SAMPLE_CERTIFICATE} status="valid" />
        </div>
      </main>
    </>
  );
}
