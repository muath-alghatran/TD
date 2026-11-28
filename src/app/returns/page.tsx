import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { OwnerPending, PolicyPage, PolicySection } from "@/components/policy/PolicyPage";
import { CENTER } from "@/lib/center-info";

export const metadata: Metadata = pageMetadata({
  title: "الاسترجاع والاستبدال",
  description: `مسودة سياسة الاسترجاع والاستبدال في ${CENTER.legalName} للقطع والمفاتيح والخدمات.`,
  path: "/returns",
});

export default function ReturnsPage() {
  return (
    <PolicyPage title="الاسترجاع والاستبدال" intro="متى تقدر ترجع القطعة أو تستبدلها، وكيف.">
      <PolicySection title="القطع والمفاتيح">
        <p>
          مدة الاسترجاع أو الاستبدال وشروطه: <OwnerPending>يحددها المالك</OwnerPending>. القطعة اللي ما تناسب سيارتك نتكفل بها
          إذا كان الخطأ منا.
        </p>
      </PolicySection>
      <PolicySection title="الخدمات المنفذة">
        <p>
          الشغل المنفذ يغطيه الضمان المكتوب حسب القطعة وجودتها. <OwnerPending>تفاصيل الاسترجاع المالي يحددها المالك</OwnerPending>.
        </p>
      </PolicySection>
      <PolicySection title="العربون">
        <p>
          حالات استرجاع العربون إذا ألغيت الطلب: <OwnerPending>يحددها المالك</OwnerPending>.
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
