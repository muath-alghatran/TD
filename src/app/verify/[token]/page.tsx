import type { Metadata } from "next";
import { DemoVerify } from "@/components/certificate/DemoVerify";
import { VerifyView } from "@/components/certificate/VerifyView";
import { BackRow } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { PageTransition } from "@/components/shell/PageTransition";
import { WARRANTY_PENDING_LINE, documentView, getMaintenanceDocument, todayIso } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import "@/components/certificate/document.css";

/** حالة الضمان تُحسب بتاريخ اليوم عند كل طلب — لا تُجمَّد وقت البناء */
export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "التحقق من وثيقة الصيانة",
  description: "صفحة التحقق من وثيقة صيانة السيارة برمزها: حالة الوثيقة، وبيانات السيارة، والقطع المركبة بجودتها، وحالة الضمان.",
  noindex: true,
});

/**
 * ما يفتحه رمز QR في وثيقة الصيانة. الرمز يُبحث عنه في جدول الوثائق في الخادم (ومنه وثيقة
 * المثال ‎/verify/sample‎)، وما ليس في الجدول يُعرض «غير موجودة» ثم يُبحث عنه في وثائق العرض
 * التجريبي على الجهاز بعد التحميل.
 */
export default async function VerifyPage({ params }: PageProps<"/verify/[token]">) {
  const { token } = await params;
  const row = await getMaintenanceDocument(token);
  const today = todayIso();
  return (
    <>
      <TopBar back="/" />
      <PageTransition>
        <BackRow label="التحقق من الوثيقة" />
        <main id="main" className="screen">
          <div className="page verify-page">
            {row ? (
              <VerifyView data={documentView(row, today)} status={row.status} today={today} />
            ) : (
              <DemoVerify token={token} pendingLine={WARRANTY_PENDING_LINE} />
            )}
          </div>
        </main>
      </PageTransition>
    </>
  );
}
