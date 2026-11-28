import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { Suspense } from "react";
import { PartsCatalog } from "@/components/parts/PartsCatalog";
import { PartsExplorer } from "@/components/parts/PartsExplorer";
import { AppBar } from "@/components/shell/AppBar";
import { Icon } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";
import { getPartsCatalog, listEnabledVehicles, listGrades, listWarrantyRules } from "@/lib/data";
import { buildWhatsAppLink, buildVehicleNotListedMessage } from "@/lib/whatsapp-requests";
import { PageTransition } from "@/components/shell/PageTransition";

export const metadata: Metadata = pageMetadata({
  title: "قطع الكهرباء والمكيف",
  description: `قطع الكهرباء والمكيف لأشهر السيارات في ${CENTER.city}: دينمو، سلف، بطارية، بواجي، كويلات، حساسات، وكمبروسر المكيف. بجودتين وكالة أو درجة أولى، والضمان مكتوب يشمل التركيب.`,
  path: "/parts",
});

/**
 * قطع الكهرباء والمكيف فقط. المقدمة والقطع الشائعة والفئات تُعرض من الخادم، والسيارة والبحث
 * وطلب القطعة فوقها في المتصفح.
 */
export default async function PartsPage() {
  const [catalog, grades, rules, vehicles] = await Promise.all([getPartsCatalog(), listGrades(), listWarrantyRules(), listEnabledVehicles()]);
  const askLink = buildWhatsAppLink(buildVehicleNotListedMessage(""));

  const staticCatalog = <PartsCatalog categories={catalog.categories} types={catalog.types} />;

  return (
    <PageTransition>
      <AppBar title="قطع الكهرباء" titleAs="div" />
      <main id="main" className="screen has-actionbar">
        <div className="page narrow">
          <header className="parts-intro">
            <h1 className="parts-title">قطع الكهرباء والمكيف لأشهر السيارات</h1>
            <p className="lead-note">
              اطلب القطعة بالجودة اللي تبيها: وكالة أو درجة أولى. نأكد التوفر والسعر معك قبل أي دفع، والضمان مكتوب يشمل التركيب عندنا.
            </p>
            <a href={askLink} target="_blank" rel="noopener noreferrer" className="sec-link" style={{ marginTop: 8 }}>
              سيارتك مو في القائمة؟ اسألنا
              <Icon name="chevronLeft" size={15} />
            </a>
          </header>
          <Suspense fallback={staticCatalog}>
            <PartsExplorer
              categories={catalog.categories}
              types={catalog.types}
              grades={grades}
              rules={rules}
              vehicles={vehicles}
              outOfScopeTerms={catalog.outOfScopeTerms}
            >
              {staticCatalog}
            </PartsExplorer>
          </Suspense>
        </div>
      </main>
    </PageTransition>
  );
}
