import type { Metadata } from "next";
import { VerifyNotFound, VerifyView } from "@/components/certificate/VerifyView";
import { BackRow } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { PageTransition } from "@/components/shell/PageTransition";
import { documentView, getMaintenanceDocument, todayIso } from "@/lib/data";
import { isTrial } from "@/lib/db/driver";
import { pageMetadata } from "@/lib/seo";

/** حالة الضمان تُحسب بتاريخ اليوم عند كل طلب — لا تُجمَّد وقت البناء */
export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "التحقق من وثيقة الصيانة",
  description: "صفحة التحقق من وثيقة صيانة السيارة برمزها: حالة الوثيقة، وبيانات السيارة، والقطع المركبة بجودتها، وحالة الضمان.",
  noindex: true,
});

/**
 * ما يفتحه رمز QR في وثيقة الصيانة. الرمز يُقرأ من القاعدة بدالة token_document (ومنها وثيقة المثال
 * ‎/verify/sample‎)، ورقم الجوال يصل مموّهاً من القاعدة نفسها. وفي بيئة التجربة تُختم الوثيقة «نموذج».
 */
export default async function VerifyPage({ params }: PageProps<"/verify/[token]">) {
  const { token } = await params;
  const row = await getMaintenanceDocument(token);
  const today = todayIso();
  const trial = isTrial();
  return (
    <>
      <TopBar back="/" />
      <PageTransition>
        <BackRow label="التحقق من الوثيقة" />
        <main id="main" className="screen">
          <div className="page verify-page">
            {row ? <VerifyView data={documentView({ ...row, sample: row.sample || trial }, today)} status={row.status} today={today} /> : <VerifyNotFound />}
          </div>
        </main>
      </PageTransition>
    </>
  );
}
