import type { Metadata } from "next";
import { OwnerPending, PolicyPage, PolicySection } from "@/components/policy/PolicyPage";
import { CENTER } from "@/lib/center-info";
import { getPolicy } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "سياسة الشحن",
  description: `سياسة شحن قطع الغيار من ${CENTER.legalName}: التغليف والتسليم والاستلام.`,
  path: "/shipping-policy",
});

/** فقرات النص: سطر فارغ يفصل بين فقرتين. نص عادي يُعرض كما كتبه القائد، بلا HTML */
function paragraphs(body: string): string[] {
  return body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * سياسة الشحن (برومت v3.0 §4.5): النص من جدول policies (slug = shipping) ولا يُكتب هنا. حالتها «مسودة»
 * حتى يعتمدها القائد من لوحة التحكم، وبلا نص يظهر العنوان وعلامة «مسودة» وسطر «النص يكتبه المالك».
 */
export default async function ShippingPolicyPage() {
  const policy = await getPolicy("shipping");
  const title = policy?.title ?? "سياسة الشحن";
  const body = policy?.body?.trim() ? paragraphs(policy.body) : [];
  return (
    <PolicyPage title={title} intro="كيف نجهز طلب القطع ونشحنه ونسلمه." status={policy?.status === "approved" && body.length > 0 ? "approved" : "draft"}>
      {body.length > 0 ? (
        <PolicySection title="تفاصيل الشحن">
          {body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </PolicySection>
      ) : (
        <PolicySection title="تفاصيل الشحن">
          <p>
            <OwnerPending>النص يكتبه المالك</OwnerPending>
          </p>
        </PolicySection>
      )}
    </PolicyPage>
  );
}
