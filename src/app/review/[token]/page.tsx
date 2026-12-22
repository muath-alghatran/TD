import type { Metadata } from "next";
import Link from "next/link";
import { ReviewForm } from "@/components/review/ReviewForm";
import { BackRow } from "@/components/shell/PageHead";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { toDbError } from "@/lib/db/errors";
import { getSession } from "@/lib/db/session";
import { tokenReview } from "@/lib/db/tokens";
import { pageMetadata } from "@/lib/seo";

/** يعتمد على حالة الرمز (مستخدم أو لا) والجلسة: لا تخزين مؤقت */
export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "قيّم طلبك",
  description: "قيّم طلبك من ترست درايف: القطعة، والتغليف، والتوصيل.",
  noindex: true,
});

function Message({ title, children, href, action }: { title: string; children: string; href: string; action: string }) {
  return (
    <section className="card empty" aria-labelledby="review-msg">
      <span className="tile-ic">
        <Icon name="badgeCheck" size={22} strokeWidth={1.75} />
      </span>
      <h1 id="review-msg" className="empty-title">
        {title}
      </h1>
      <p>{children}</p>
      <Link href={href} className="btn btn-secondary">
        {action}
      </Link>
    </section>
  );
}

/** التقييم لمرة واحدة برمزه: يقرؤه الزائر من دالة القاعدة token_review، ولا يُقبل إلا مرة واحدة */
export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let review = null;
  try {
    review = await tokenReview(token);
  } catch (error) {
    console.error("[review] تعذّرت قراءة الرابط", toDbError(error).code);
  }
  const session = await getSession();
  let body;
  if (!review) {
    body = (
      <Message title="رابط التقييم غير صحيح" href="/orders" action="طلباتي">
        ما وجدنا طلباً بهذا الرابط. افتحه من الرسالة كاملاً.
      </Message>
    );
  } else if (review.used) {
    body = (
      <Message title="قيّمت هذا الطلب من قبل" href="/orders" action="طلباتي">
        التقييم يُقبل مرة واحدة لكل طلب. شكراً لك.
      </Message>
    );
  } else {
    body = (
      <ReviewForm
        token={token}
        code={review.request_code}
        items={review.items}
        kind={review.kind}
        delivery={review.fulfillment === "ship" || review.fulfillment === "local"}
        canUpload={session.kind === "customer"}
      />
    );
  }
  return (
    <>
      <TopBar back="/orders" />
      <PageTransition>
        <BackRow label="قيّم طلبك" back="/orders" />
        <main id="main" className="screen">
          <div className="page narrow after-page">{body}</div>
        </main>
      </PageTransition>
    </>
  );
}
