import type { Metadata } from "next";
import { DocumentRoute } from "@/components/orders/DocumentRoute";
import { PageTransition } from "@/components/shell/PageTransition";
import { getDocumentContext } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "وثيقة الصيانة",
  description: "وثيقة صيانة سيارتك من ترست درايف: الخدمات المنفذة، والقطع المركبة بجودتها، والكشفية، والضمان، ورمز التحقق.",
  noindex: true,
});

/**
 * وثيقة صيانة الطلب المسلَّم بمقاس A4. الخادم يقرأ ما يحتاجه توليد الوثيقة من الجداول ويمرره،
 * والوثيقة نفسها من المخزن التجريبي على الجهاز. ‎?from=admin‎ عرض المشرف من اللوحة التجريبية.
 */
export default async function OrderDocumentPage({ params, searchParams }: PageProps<"/orders/[id]/document">) {
  const [{ id }, { from }, context] = await Promise.all([params, searchParams, getDocumentContext()]);
  return (
    <PageTransition>
      <DocumentRoute id={id} context={context} adminView={from === "admin"} />
    </PageTransition>
  );
}
