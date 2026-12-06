import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PartsCatalog } from "@/components/parts/PartsCatalog";
import { PartsStore } from "@/components/parts/PartsStore";
import { AppBar } from "@/components/shell/AppBar";
import { PageTransition } from "@/components/shell/PageTransition";
import { Icon } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";
import { getPartsCatalog, getVehicleCatalog } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import { buildVehicleNotListedMessage, buildWhatsAppLink } from "@/lib/whatsapp-requests";

export const metadata: Metadata = pageMetadata({
  title: "قطع الغيار",
  description: `قطع الغيار في ${CENTER.city}: الكهرباء والتكييف، والميزان وعضلات السيارة، والفرامل والتبريد والوقود والعادم. بجودتين وكالة أو درجة أولى، والضمان مكتوب يشمل التركيب.`,
  path: "/parts",
});

/**
 * متجر القطع بثلاث خطوات (برومت v2.0، القسم 5): سيارتك، ثم القطعة (بحث واحد والأنظمة الأربعة
 * والقطع الشائعة والمخطط)، ثم صفحة القطعة. المقدمة والأنظمة بفئاتها وقطعها تُعرض من الخادم
 * كاملة، والسيارة والبحث وفتح الأنظمة فوقها في المتصفح.
 */
export default async function PartsPage() {
  const [catalog, vehicleCatalog] = await Promise.all([getPartsCatalog(), getVehicleCatalog()]);
  const askLink = buildWhatsAppLink(buildVehicleNotListedMessage(""));

  return (
    <PageTransition>
      <AppBar title="قطع الغيار" titleAs="div" />
      <main id="main" className="screen">
        <div className="page narrow parts-page">
          <header className="parts-intro">
            <h1 className="parts-title">قطع الغيار لسيارتك</h1>
            <p className="lead-note">
              اختر سيارتك ثم القطعة، واطلبها بالجودة اللي تبيها: وكالة أو درجة أولى. نأكد التوفر والسعر معك قبل أي دفع، والضمان مكتوب يشمل التركيب عندنا.
            </p>
            <div className="parts-intro-links">
              <Link href="/symptoms" className="sec-link">
                ما تعرف وش القطعة؟ اختر اللي تحسه
                <Icon name="chevronLeft" size={15} />
              </Link>
              <a href={askLink} target="_blank" rel="noopener noreferrer" className="sec-link">
                سيارتك مو في القائمة؟ اسألنا
                <Icon name="chevronLeft" size={15} />
              </a>
            </div>
          </header>
          <Suspense fallback={<PartsCatalog systems={catalog.systems} categories={catalog.categories} types={catalog.types} />}>
            <PartsStore catalog={catalog} vehicleCatalog={vehicleCatalog} />
          </Suspense>
        </div>
      </main>
    </PageTransition>
  );
}
