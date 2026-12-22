import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FaqList } from "@/components/home/FaqSection";
import { vatNoteNow } from "@/components/requests/price-text";
import { BackRow } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { TasfiyaGradeSection } from "@/components/tasfiya/TasfiyaGradeSection";
import { Icon } from "@/components/ui/Icon";
import { BodyArt } from "@/components/vehicle/BodyArt";
import { CENTER } from "@/lib/center-info";
import { allTasfiyaSlugs, fillFaq, getPublicSettings, getTasfiyaContent, getTasfiyaOffer, listFaq, listGrades, listWarrantyRules } from "@/lib/data";
import { tasfiyaPhoto } from "@/lib/data/media";
import { formatYearRange, vehicleName } from "@/lib/format";
import { OG_IMAGE_URL } from "@/lib/seo";
import { buildWhatsAppLink } from "@/lib/whatsapp-requests";
import { PageTransition } from "@/components/shell/PageTransition";
import { jsonLdHtml } from "@/lib/json-ld";

const OG_ALT = `${CENTER.nameAr}: ${CENTER.tagline}`;

export function generateStaticParams() {
  return allTasfiyaSlugs().map((slug) => ({ slug }));
}

export const dynamicParams = false;

/** «تصفية كهرباء أكورد 2013-2017 في حائل» — السنوات لاتينية في العنوان لأن الناس تبحث بها هكذا */
function pageTitle(offer: { title: string; year_from: number; year_to: number }): string {
  return `${offer.title} ${offer.year_from}-${offer.year_to} في ${CENTER.city}`;
}

export async function generateMetadata({ params }: PageProps<"/packages/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const offer = await getTasfiyaOffer(slug);
  if (!offer) return { title: "عرض غير موجود" };
  const { includesLine } = await getTasfiyaContent();
  const title = pageTitle(offer);
  const description = `${offer.title} لموديلات ${offer.year_from}-${offer.year_to}: ${includesLine}، بجودتين وكالة أو درجة أولى، وتستلم سيارتك مع الكشفية. ${CENTER.legalName} في ${CENTER.city}.`;
  return {
    title,
    description,
    alternates: { canonical: `/packages/${offer.slug}` },
    openGraph: {
      type: "website",
      locale: "ar_SA",
      siteName: CENTER.nameAr,
      title: `${title} — ${CENTER.nameAr}`,
      description,
      url: `/packages/${offer.slug}`,
      // تعريف openGraph هنا يُسقط صورة الجذر الموروثة — نعيدها صراحةً لمعاينة رابط واتساب
      images: [{ url: OG_IMAGE_URL, width: 1200, height: 630, alt: OG_ALT }],
    },
  };
}

/**
 * عرض «تصفية كهرباء» لموديل محدد — بنفس روابط باقات الترهيم السابقة وقالبها: رأس فولاذي فيه
 * صورة السيارة أو رسمة هيكلها، ثم مفتاح الجودة والسعر لكل جودة من جدول الأسعار، والقطع الجديدة
 * بضمانها، وشغل اليد، و«كيف تتم»، والأسئلة. «اطلب العرض» يفتح الحجز بالعرض والجودة مختارين.
 */
export default async function TasfiyaOfferPage({ params }: PageProps<"/packages/[slug]">) {
  const { slug } = await params;
  const offer = await getTasfiyaOffer(slug);
  if (!offer) notFound();

  const [content, grades, rules, faqRows, settings] = await Promise.all([
    getTasfiyaContent(),
    listGrades(),
    listWarrantyRules(),
    listFaq("tasfiya"),
    getPublicSettings(),
  ]);
  const years = formatYearRange(offer.year_from, offer.year_to);
  const photo = tasfiyaPhoto(offer.slug);
  const car = vehicleName(offer.brand_ar, offer.model_ar);
  const faq = faqRows.map((row) => fillFaq(row, { vehicle: car, years }));
  const whatsapp = buildWhatsAppLink(
    [`استفسار عن عرض — ${CENTER.nameAr}`, "", `العرض: ${offer.title} ${years}`, "سنة سيارتي: "].join("\n"),
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: pageTitle(offer),
    serviceType: "تصفية كهرباء السيارات",
    areaServed: { "@type": "City", name: CENTER.city },
    provider: { "@type": "AutoRepair", name: CENTER.legalName, telephone: CENTER.phoneTel },
  };

  return (
    <>
      <TopBar back="/#packages" />
      <PageTransition>
        <BackRow label="عروض تصفية الكهرباء" back="/#packages" />
        <main id="main" className="screen has-actionbar">
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }} />

          <div className="page narrow">
            <section className="steel block pkg-hero" aria-labelledby="pkg-title">
              {photo ? (
                <figure className="pkg-hero-photo">
                  <Image
                    src={photo}
                    alt={car}
                    fill
                    sizes="(max-width: 767px) 100vw, 720px"
                    loading="eager"
                    fetchPriority="high"
                    style={{ objectFit: "cover" }}
                  />
                </figure>
              ) : (
                <BodyArt body={offer.body} className="pkg-hero-art" />
              )}
              <h1 id="pkg-title" className="pkg-title">
                {offer.title}
              </h1>
              <p className="pkg-hero-sub">
                {car}، موديلات {years}
              </p>
              <p className="pkg-hero-incl">{content.includesLine}</p>
            </section>
          </div>

          <div className="page narrow">
            <div style={{ marginTop: 22 }}>
              <TasfiyaGradeSection
                offer={offer}
                grades={grades}
                parts={content.parts}
                rules={rules}
                whatsappHref={whatsapp}
                vatNote={vatNoteNow(settings.vat)}
              />
            </div>

            <section style={{ marginTop: 28 }} aria-labelledby="labor-title">
              <h2 id="labor-title" className="sec-title">
                شغل اليد
              </h2>
              <ul className="card check-list" style={{ marginTop: 12 }}>
                {content.labor.map((item) => (
                  <li key={item}>
                    <Icon name="check" size={17} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* كيف تتم: خطوات متسلسلة على الطريق نفسه في صفحة الهوية */}
            <h2 className="sec-title" style={{ marginTop: 34 }}>
              كيف تتم
            </h2>
            <div className="route">
              <i className="route-lane" aria-hidden="true" />
              <i className="route-center" aria-hidden="true" />
              <ol>
                {content.steps.map((step) => (
                  <li key={step.n} className="route-stop">
                    <i aria-hidden="true" />
                    <div className="route-stop-hd">
                      <span className="route-n">{step.n}</span>{" "}
                    </div>
                    <div className="route-stop-say">{step.text}</div>
                  </li>
                ))}
              </ol>
            </div>

            <section style={{ marginTop: 34 }} aria-labelledby="pkg-faq-title">
              <h2 id="pkg-faq-title" className="sec-title">
                أسئلة عن العرض
              </h2>
              <FaqList items={faq} />
            </section>

            <Link href="/#packages" className="sec-link" style={{ marginTop: 22 }}>
              كل عروض تصفية الكهرباء
              <Icon name="chevronLeft" size={15} />
            </Link>
          </div>
        </main>
      </PageTransition>
    </>
  );
}
