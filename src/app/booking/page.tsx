import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { BookingForm, type BookingOffer } from "@/components/requests/BookingForm";
import { AppBar } from "@/components/shell/AppBar";
import { CENTER } from "@/lib/center-info";
import { PRICE_AFTER_CONFIRM, getBookingRules, getTasfiyaOffer, groupServices, listGrades, getVehicleCatalog, listServices } from "@/lib/data";
import { formatYearRange } from "@/lib/format";
import { PageTransition } from "@/components/shell/PageTransition";

/** ‎?package=‎ من صفحة عرض تصفية (و‎?grade=‎ بالجودة المختارة): الحجز يصير طلب ذلك العرض */
async function offerFrom(slug: unknown, grade: unknown): Promise<BookingOffer | null> {
  if (typeof slug !== "string") return null;
  const offer = await getTasfiyaOffer(slug);
  if (!offer) return null;
  const grades = await listGrades();
  return {
    slug: offer.slug,
    label: `${offer.title} ${formatYearRange(offer.year_from, offer.year_to)}`,
    gradeName: grades.find((g) => g.key === grade)?.name ?? null,
  };
}

export async function generateMetadata({ searchParams }: PageProps<"/booking">): Promise<Metadata> {
  const { package: slug, grade } = await searchParams;
  const offer = await offerFrom(slug, grade);
  return pageMetadata({
    title: offer ? `طلب عرض: ${offer.label}` : "حجز موعد",
    description: offer
      ? `اطلب ${offer.label} في ${CENTER.legalName}: اختر اليوم والوقت من التقويم، ونأكد اللي يحتاج تبديل والسعر معك بعد الفحص.`
      : `احجز موعدك في ${CENTER.legalName} من التقويم: ميزان أذرعة بالكمبيوتر، وفحص وتبديل عضلات السيارة، وفحص الكهرباء والكمبيوتر، والبطارية، والدينمو والسلف، والمفاتيح، وكهرباء المكيف. كل الأيام عدا الجمعة.`,
    path: "/booking",
  });
}

export default async function BookingPage({ searchParams }: PageProps<"/booking">) {
  const { vehicle, package: slug, grade, service, note } = await searchParams;
  const [offer, services, rules, catalog] = await Promise.all([offerFrom(slug, grade), listServices(), getBookingRules(), getVehicleCatalog()]);
  return (
    <PageTransition>
      <AppBar title={offer ? "طلب عرض" : "حجز موعد"} backHref={offer ? `/packages/${offer.slug}` : "/"} />
      <main id="main" className="screen has-actionbar">
        <BookingForm
          groups={groupServices(services)}
          priceLine={PRICE_AFTER_CONFIRM}
          rules={rules}
          catalog={catalog}
          initialService={typeof service === "string" ? service : undefined}
          initialNotes={typeof note === "string" ? note : undefined}
          vehicleId={typeof vehicle === "string" ? vehicle : undefined}
          offer={offer ?? undefined}
        />
      </main>
    </PageTransition>
  );
}
