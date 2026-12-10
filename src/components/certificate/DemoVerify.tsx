"use client";

import { DemoBanner } from "@/components/shell/DemoBanner";
import { toDocumentView, todayIso } from "@/lib/certificate-schema";
import { findDocumentByToken } from "@/lib/demo/documents";
import { useDemoDocuments } from "@/lib/demo/document-hooks";
import { VerifyNotFound, VerifyView } from "./VerifyView";
import "./document.css";

/**
 * رمز ليس في الجدول: قد يكون وثيقة عرض تجريبي مخزّنة على هذا الجهاز. الخادم يرسم «غير موجودة»
 * (لقطة الخادم فارغة)، وبعد الترطيب تُقرأ وثائق الجهاز: إن وُجدت عُرضت تحت ملاحظة «عرض تجريبي».
 */
export function DemoVerify({ token, pendingLine }: { token: string; pendingLine: string }) {
  const documents = useDemoDocuments();
  const row = findDocumentByToken(documents, token);
  if (!row) return <VerifyNotFound />;
  const today = todayIso();
  return (
    <>
      <div className="verify-demo">
        <DemoBanner bare>هذه الوثيقة مولّدة ببيانات مثال ومخزّنة على هذا الجهاز</DemoBanner>
      </div>
      <VerifyView data={toDocumentView(row, today, { siteUrl: window.location.origin, pendingLine })} status={row.status} today={today} />
    </>
  );
}
