import type { Metadata } from "next";
import { FaqSection } from "@/components/home/FaqSection";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeJourneySlot } from "@/components/home/HomeJourneySlot";
import { IdentityStrip } from "@/components/home/IdentityStrip";
import { OrdersStrip } from "@/components/home/OrdersStrip";
import { PromisesRail } from "@/components/home/PromisesRail";
import { ServicesBoard } from "@/components/home/ServicesBoard";
import { Specialties } from "@/components/home/Specialties";
import { TasfiyaOffers } from "@/components/home/TasfiyaOffers";
import { VisitStrip } from "@/components/home/VisitStrip";
import { RevealObserver } from "@/components/shell/RevealObserver";
import { TabBar } from "@/components/shell/TabBar";
import { CENTER } from "@/lib/center-info";
import { getSite, getTasfiyaContent, listFaq, listTasfiyaOffers } from "@/lib/data";
import { tasfiyaPhoto } from "@/lib/data/media";
import { OG_IMAGE_URL } from "@/lib/seo";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";

/** ترقيم getDay: 0 = الأحد */
const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const metadata: Metadata = {
  title: { absolute: `${CENTER.tagline} — ${CENTER.nameAr}` },
  description: CENTER.summary,
  // الرئيسية لا تمر على pageMetadata، فرابطها الأساسي هنا
  alternates: { canonical: "/" },
  openGraph: {
    url: "/",
    title: `${CENTER.tagline} — ${CENTER.nameAr}`,
    description: CENTER.summary,
    images: [{ url: OG_IMAGE_URL, width: 1200, height: 630, alt: `${CENTER.nameAr}: ${CENTER.tagline}` }],
  },
};

/**
 * الرئيسية من فوق لتحت (docs/brief-v2.0.md §3 و§9): الواجهة وفيها زرّا «احجز موعد» و«اطلب قطعة» ·
 * «زرنا في المركز» · الطلب النشط (أو طريق الزائر) · «طلباتي» · «ماذا تحتاج اليوم؟» ·
 * «تخصصاتنا» الثلاثة (والمفاتيح تظهر فيها مرة واحدة) · عروض التصفية · الوعود · أهم ثلاثة أسئلة
 * مع رابط للباقي · «نؤمن بأن الموثوقية…»، وتحتها لوحة تعريف المركز والفوتر (في layout.tsx).
 */
export default async function HomePage() {
  const [site, offers, tasfiya, faq] = await Promise.all([
    getSite(),
    listTasfiyaOffers(),
    getTasfiyaContent(),
    listFaq("home"),
  ]);
  const photos = Object.fromEntries(offers.map((o) => [o.slug, tasfiyaPhoto(o.slug)]));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "AutoRepair",
    name: site.legal_name,
    alternateName: [site.name_ar, site.name_en],
    description: CENTER.summary,
    telephone: site.phone_e164,
    hasMap: site.map_url,
    areaServed: { "@type": "City", name: site.city },
    address: { "@type": "PostalAddress", addressLocality: site.city, addressCountry: "SA", ...(site.address ? { streetAddress: site.address } : {}) },
    openingHoursSpecification: site.opening_periods.map((p) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: WEEKDAYS_EN.filter((_, day) => !site.closed_weekdays.includes(day)),
      opens: p.from,
      closes: p.to,
    })),
  };

  return (
    <>
      <TopBar hero />
      <PageTransition>
        <main id="main" className="screen has-tabbar home">
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
          <HomeHero />
          <VisitStrip site={site} />
          {/* الطلب النشط (أو طريق الزائر) وبطاقة «طلباتي»: تحت بعض، وجنب بعض على الكمبيوتر */}
          <div className="page home-block home-pair">
            <HomeJourneySlot />
            <OrdersStrip />
          </div>
          <ServicesBoard />
          <Specialties />
          <TasfiyaOffers offers={offers} photos={photos} includesLine={tasfiya.includesLine} />
          <PromisesRail />
          <FaqSection items={faq} className="page home-sec faq-sec" moreHref="/support#faq" />
          <IdentityStrip />
        </main>
      </PageTransition>
      <TabBar />
      <RevealObserver />
    </>
  );
}
