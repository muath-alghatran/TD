import type { Metadata } from "next";
import Link from "next/link";
import { DiagramShell } from "@/components/diagram/DiagramShell";
import { PartsStore } from "@/components/parts/PartsStore";
import { BackRow } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { PageTransition } from "@/components/shell/PageTransition";
import { Icon } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";
import { getPartsCatalog, getVehicleCatalog, listVehicleImages } from "@/lib/data";
import { bodyName } from "@/lib/data/vehicles";
import { placedParts } from "@/lib/diagram/zone-parts";
import { pageMetadata } from "@/lib/seo";
import { DEFAULT_BODY } from "@/lib/vehicle-choice";
import { buildVehicleNotListedMessage, buildWhatsAppLink } from "@/lib/whatsapp-requests";

export const metadata: Metadata = pageMetadata({
  title: "قطع الغيار",
  description: `قطع الغيار في ${CENTER.city}: الكهرباء والتكييف، والميزان وعضلات السيارة، والفرامل والتبريد والوقود والعادم. بجودتين وكالة أو درجة أولى، والضمان مكتوب يشمل التركيب.`,
  path: "/parts",
});

/**
 * متجر القطع بثلاث خطوات (برومت v2.0، القسم 5): سيارتك، ثم القطعة (بحث واحد، ومخطط السيارة،
 * والأنظمة الأربعة والقطع الشائعة)، ثم صفحة القطعة. ترتيب الصفحة (برومت v2.1، القسم 7): المقدمة،
 * منتقي السيارة، البحث، مخطط السيارة، ثم الأنظمة والقطع. الصفحة ثابتة، وأقسامها الخمسة تصل من الخادم
 * في ترتيبها ومقاساتها، ومخطط السيارة بهيكله الافتراضي (DiagramShell). سيارة العميل وهيكلها، وما في
 * الرابط من نظام وبحث، تدخل في المتصفح. أقسام الصفحة بعمود القراءة، والمخطط وحده بعرض الصفحة من
 * 1024px (.parts-store في globals.css).
 */
export default async function PartsPage() {
  const [catalog, vehicleCatalog, vehicleImages] = await Promise.all([getPartsCatalog(), getVehicleCatalog(), listVehicleImages()]);
  const askLink = buildWhatsAppLink(buildVehicleNotListedMessage(""));

  return (
    <>
      <TopBar back="/" />
      <PageTransition>
        <BackRow label="قطع الغيار" />
        <main id="main" className="screen">
          <div className="page parts-page parts-store">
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
            <PartsStore
              catalog={catalog}
              vehicleCatalog={vehicleCatalog}
              vehicleImages={vehicleImages}
              diagramShell={<DiagramShell body={DEFAULT_BODY} bodyLabel={bodyName(DEFAULT_BODY)} parts={placedParts(catalog.types)} />}
            />
          </div>
        </main>
      </PageTransition>
    </>
  );
}
