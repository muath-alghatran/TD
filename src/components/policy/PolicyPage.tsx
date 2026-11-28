import type { ReactNode } from "react";
import { AppBar } from "@/components/shell/AppBar";
import { PageTransition } from "@/components/shell/PageTransition";
import { Icon } from "@/components/ui/Icon";

/**
 * قالب صفحات السياسات: مسودة عليها «مسودة» واضحة لين يعتمدها المالك. النصوص النهائية لا
 * تُكتب من عندنا — ما ينتظر قراره يظهر «يحدده المالك».
 */
export function PolicyPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <PageTransition>
      {/* عنوان الصفحة h1 داخل المقال، فعنوان الرأس نص عادي: h1 واحد فقط */}
      <AppBar title={title} titleAs="div" />
      <main id="main" className="screen">
        <article className="page narrow policy">
          <p className="policy-draft" role="note">
            <Icon name="fileText" size={16} />
            <b>مسودة</b> — لم يعتمدها المالك بعد، وقد تتغير.
          </p>
          <h1 className="policy-title">{title}</h1>
          <p className="lead-note">{intro}</p>
          {children}
        </article>
      </main>
    </PageTransition>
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
