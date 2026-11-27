import Image from "next/image";
import Link from "next/link";
import { Corners } from "@/components/ui/Corners";
import { Icon } from "@/components/ui/Icon";
import { BodyArt } from "@/components/vehicle/BodyArt";
import type { TasfiyaOffer } from "@/lib/data/tasfiya";
import { formatYearRange } from "@/lib/format";
import { TasfiyaCardPrice } from "./TasfiyaPrice";

/**
 * بطاقة عرض تصفية: صورة السيارة الحقيقية إن وُجدت، وإلا رسمة نوع الهيكل · العنوان ·
 * السنوات · السعر أو «السعر بعد الفحص» · سطر الشمول. البطاقة كلها رابط واحد لصفحة العرض.
 */
export function TasfiyaCard({ offer, photo, includesLine }: { offer: TasfiyaOffer; photo: string | null; includesLine: string }) {
  return (
    <Link href={`/packages/${offer.slug}`} className="blueprint pkg-card">
      <Corners />
      {photo ? (
        <span className="pkg-photo">
          <Image
            src={photo}
            alt={`${offer.brand_ar} ${offer.model_ar}`}
            fill
            sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 290px"
            style={{ objectFit: "cover" }}
          />
        </span>
      ) : (
        <BodyArt body={offer.body} className="pkg-art" />
      )}
      <span className="pkg-name">{offer.title}</span>{" "}
      <span className="pkg-years">{formatYearRange(offer.year_from, offer.year_to)}</span>{" "}
      <TasfiyaCardPrice slug={offer.slug} base={offer.prices} />{" "}
      <span className="pkg-incl">{includesLine}</span>
      <span className="pkg-go" aria-hidden="true">
        <Icon name="chevronLeft" size={18} />
      </span>
    </Link>
  );
}
