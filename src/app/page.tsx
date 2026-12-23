import type { Metadata } from "next";
import { CentreNow } from "@/components/home/CentreNow";
import { FaqSection } from "@/components/home/FaqSection";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeJourneySlot } from "@/components/home/HomeJourneySlot";
import { IdentityStrip } from "@/components/home/IdentityStrip";
import { ORDERS_HINT_SCRIPT } from "@/components/home/orders-hint";
import { OrdersStrip } from "@/components/home/OrdersStrip";
import { PromisesRail } from "@/components/home/PromisesRail";
import { ServicesBoard } from "@/components/home/ServicesBoard";
import { Specialties } from "@/components/home/Specialties";
import { TasfiyaOffers } from "@/components/home/TasfiyaOffers";
import { VisitStrip } from "@/components/home/VisitStrip";
import { deadlineSettingsFrom } from "@/components/requests/reply-promise";
import { RevealObserver } from "@/components/shell/RevealObserver";
import { TabBar } from "@/components/shell/TabBar";
import { CENTER } from "@/lib/center-info";
import { getBookingRules, getPublicSettings, getSite, getTasfiyaContent, listFaq, listTasfiyaOffers } from "@/lib/data";
import { tasfiyaPhoto } from "@/lib/data/media";
import { OG_IMAGE_URL } from "@/lib/seo";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";
import { jsonLdHtml } from "@/lib/json-ld";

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
 * «المركز الآن» · «زرنا في المركز» · «ماذا تحتاج اليوم؟» · الطلب النشط (أو طريق الزائر) · «طلباتي» (لمن عنده طلب) ·
 * «تخصصاتنا» الثلاثة (والمفاتيح تظهر فيها مرة واحدة) · عروض التصفية · الوعود · أهم ثلاثة أسئلة
 * مع رابط للباقي · «نؤمن بأن الموثوقية…»، وتحتها لوحة تعريف المركز والفوتر (في layout.tsx).
 */
export default async function HomePage() {
  const [site, offers, tasfiya, faq, settings, rules] = await Promise.all([
    getSite(),
    listTasfiyaOffers(),
    getTasfiyaContent(),
    listFaq("home"),
    getPublicSettings(),
    getBookingRules(),
  ]);
  const deadlines = deadlineSettingsFrom(settings);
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
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }} />
          <HomeHero />
          <CentreNow deadlines={deadlines} rules={rules} capacity={settings.slot_capacity} />
          <VisitStrip site={site} />
          <ServicesBoard />
          {/* الطلب النشط (أو طريق الزائر) وبطاقة «طلباتي» لمن عنده طلب: تحت بعض، وجنب بعض على الكمبيوتر.
              السكربت يضع data-orders قبل رسم البطاقة فيحجز CSS مكانها بلا قفزة */}
          <script dangerouslySetInnerHTML={{ __html: ORDERS_HINT_SCRIPT }} />
          <div className="page home-block home-pair">
            <HomeJourneySlot deadlines={deadlines} />
            <OrdersStrip />
          </div>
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
