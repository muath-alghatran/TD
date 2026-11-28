import { TasfiyaCard } from "@/components/tasfiya/TasfiyaCard";
import type { TasfiyaOffer } from "@/lib/data/tasfiya";
import { OffersRail } from "./OffersRail";

/**
 * «عروض تصفية الكهرباء» (docs/brief-v1.2.md §4.12): على الجوال والآيباد شريط أفقي بـscroll-snap
 * يظهر فيه جزء من البطاقة التالية وتحته نقاط الصفحات، وعلى الكمبيوتر شبكة أربعة أعمدة بلا تمرير.
 */
export function TasfiyaOffers({
  offers,
  photos,
  includesLine,
}: {
  offers: TasfiyaOffer[];
  photos: Record<string, string | null>;
  includesLine: string;
}) {
  // بلا عروض منشورة لا يُرسم عنوان فوق فراغ
  if (offers.length === 0) return null;
  return (
    <section id="packages" className="page home-sec pkg-sec" aria-labelledby="packages-title" data-reveal>
      <h2 id="packages-title" className="sec-title">
        عروض تصفية الكهرباء
      </h2>
      <p className="sec-say">قطع جديدة بالجودة اللي تختارها، وشغل يد كامل</p>
      <OffersRail count={offers.length}>
        {offers.map((offer) => (
          <li key={offer.slug}>
            <TasfiyaCard offer={offer} photo={photos[offer.slug] ?? null} includesLine={includesLine} />
          </li>
        ))}
      </OffersRail>
    </section>
  );
}
