import { TasfiyaCard } from "@/components/tasfiya/TasfiyaCard";
import type { TasfiyaOffer } from "@/lib/data/tasfiya";

/** «عروض تصفية الكهرباء» بدل باقات الترهيم: عمودان على الجوال، وثلاثة على الآيباد، وأربعة على الكمبيوتر */
export function TasfiyaOffers({
  offers,
  photos,
  includesLine,
}: {
  offers: TasfiyaOffer[];
  photos: Record<string, string | null>;
  includesLine: string;
}) {
  return (
    <section id="packages" className="page pkg-sec" aria-labelledby="packages-title">
      <div className="sec-hd">
        <h2 id="packages-title" className="sec-title">
          عروض تصفية الكهرباء
        </h2>
      </div>
      <p className="sec-say">تجديد كهرباء لموديلات محددة: قطع جديدة بالجودة اللي تختارها، وشغل يد كامل.</p>
      <ul className="pkg-grid">
        {offers.map((offer) => (
          <li key={offer.slug}>
            <TasfiyaCard offer={offer} photo={photos[offer.slug] ?? null} includesLine={includesLine} />
          </li>
        ))}
      </ul>
    </section>
  );
}
