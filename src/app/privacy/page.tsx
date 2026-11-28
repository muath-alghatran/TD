import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { OwnerPending, PolicyPage, PolicySection } from "@/components/policy/PolicyPage";
import { CENTER } from "@/lib/center-info";

export const metadata: Metadata = pageMetadata({
  title: "سياسة الخصوصية",
  description: `مسودة سياسة الخصوصية في ${CENTER.legalName}: وش يجمع الموقع (الجوال، والاسم، والموقع للسطحة، وبيانات السيارة، وتفاصيل الطلب) ولماذا.`,
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <PolicyPage title="سياسة الخصوصية" intro={`وش يجمع موقع ${CENTER.nameAr} عنك، ولماذا، وكيف نتعامل معه.`}>
      <PolicySection title="وش نجمع ولماذا">
        <ul className="policy-list">
          <li>
            <b>رقم الجوال:</b> للدخول، ولنرسل لك التأكيد والمبلغ ورابط الدفع على واتساب، ونتواصل معك بخصوص طلبك.
          </li>
          <li>
            <b>الاسم:</b> لنخاطبك فيه ونعرف طلبك.
          </li>
          <li>
            <b>الموقع الجغرافي:</b> في طلب السطحة فقط، وبإذنك، لتوصل السطحة لمكانك.
          </li>
          <li>
            <b>بيانات السيارة:</b> الماركة والموديل والسنة، ورقم الهيكل واللوحة إن أضفتها، لنأكد توافق القطع ونخدم سيارتك.
          </li>
          <li>
            <b>تفاصيل الطلب:</b> الخدمة والموعد والملاحظات والجودة والمبلغ، لننفذ طلبك ونتابعه معك.
          </li>
        </ul>
      </PolicySection>
      <PolicySection title="وين تنحفظ">
        <p>
          في العرض التجريبي الحالي تنحفظ البيانات على جهازك فقط (في المتصفح). وبعد ربط قاعدة البيانات تنحفظ في خوادمنا. مدة
          الاحتفاظ: <OwnerPending>يحددها المالك</OwnerPending>.
        </p>
      </PolicySection>
      <PolicySection title="مع من نشاركها">
        <p>
          ما نبيع بياناتك. نشاركها فقط مع من يحتاجها لتنفيذ طلبك، مثل مزوّد السطحة أو بوابة الدفع.{" "}
          <OwnerPending>الجهات بالتفصيل يحددها المالك</OwnerPending>.
        </p>
      </PolicySection>
      <PolicySection title="حقوقك">
        <p>
          تقدر تطلب تعديل بياناتك أو حذفها على واتساب <span className="t-data">{CENTER.phoneDisplay}</span>.
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
