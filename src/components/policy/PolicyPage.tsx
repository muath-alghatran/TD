import type { ReactNode } from "react";
import { BackRow } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { PageTransition } from "@/components/shell/PageTransition";
import { Icon } from "@/components/ui/Icon";

/**
 * قالب صفحات السياسات: مسودة عليها «مسودة» واضحة لين يعتمدها المالك. النصوص النهائية لا
 * تُكتب من عندنا — ما ينتظر قراره يظهر «يحدده المالك».
 */
export function PolicyPage({
  title,
  intro,
  children,
  status = "draft",
}: {
  title: string;
  intro: string;
  children: ReactNode;
  /** حالة السياسة في جدول policies: «مسودة» تعرض العلامة، و«معتمدة» (approved) بعد اعتماد القائد بلا علامة */
  status?: "draft" | "approved";
}) {
  return (
    <>
      <TopBar back="/" />
      <PageTransition>
        {/* عنوان الصفحة h1 داخل المقال، واسمها في صف الرجوع نص عادي: h1 واحد فقط */}
        <BackRow label={title} />
        <main id="main" className="screen">
          <article className="page narrow policy">
            {status === "draft" && (
              <p className="policy-draft" role="note">
                <Icon name="fileText" size={16} />
                <b>مسودة</b> — لم يعتمدها المالك بعد، وقد تتغير.
              </p>
            )}
            <h1 className="policy-title">{title}</h1>
            <p className="lead-note">{intro}</p>
            {children}
          </article>
        </main>
      </PageTransition>
    </>
  );
}

export function PolicySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="policy-sec">
      <h2 className="policy-h">{title}</h2>
      {children}
    </section>
  );
}

/** ما ينتظر قرار المالك — يظهر صريحاً لا مخترعاً */
export function OwnerPending({ children }: { children: ReactNode }) {
  return <span className="owner-pending">{children}</span>;
}
