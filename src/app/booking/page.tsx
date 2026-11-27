import type { Metadata } from "next";
import { BookingForm } from "@/components/requests/BookingForm";
import { AppBar } from "@/components/shell/AppBar";
import { getTasfiyaOffer } from "@/lib/data";
import { formatYearRange } from "@/lib/format";

/** ‎?package=‎ من صفحة عرض تصفية: الحجز يصير طلب ذلك العرض */
async function offerFrom(slug: string | string[] | undefined) {
  if (typeof slug !== "string") return null;
  const offer = await getTasfiyaOffer(slug);
  return offer ? { slug: offer.slug, label: `${offer.title} ${formatYearRange(offer.year_from, offer.year_to)}` } : null;
}

export async function generateMetadata({ searchParams }: PageProps<"/booking">): Promise<Metadata> {
  const offer = await offerFrom((await searchParams).package);
  return { title: offer ? `طلب عرض — ${offer.label}` : "حجز موعد" };
}

export default async function BookingPage({ searchParams }: PageProps<"/booking">) {
  const { vehicle, package: packageSlug } = await searchParams;
  const offer = await offerFrom(packageSlug);
  return (
    <>
      <AppBar title={offer ? "طلب عرض" : "حجز موعد"} backHref={offer ? `/packages/${offer.slug}` : "/"} />
      <BookingForm vehicleId={typeof vehicle === "string" ? vehicle : undefined} offer={offer ?? undefined} />
    </>
  );
}
