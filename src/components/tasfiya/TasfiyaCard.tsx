import Image from "next/image";
import Link from "next/link";
import { BodyArt } from "@/components/vehicle/BodyArt";
import type { TasfiyaOffer } from "@/lib/data/tasfiya";
import { formatYearRange, vehicleName } from "@/lib/format";
import { TasfiyaCardPrice } from "./TasfiyaPrice";

/**
 * بطاقة عرض تصفية: صورة السيارة الحقيقية إن وُجدت، وإلا رسمة نوع الهيكل · العنوان والسنوات ·
 * سطر الشمول · السعر أو شارة «السعر بعد التأكيد». البطاقة كلها رابط واحد لصفحة العرض.
 */
export function TasfiyaCard({ offer, photo, includesLine }: { offer: TasfiyaOffer; photo: string | null; includesLine: string }) {
  return (
    <Link href={`/packages/${offer.slug}`} className="card pkg-card">
      <span className="pkg-media">
        {photo ? (
          <Image
            src={photo}
            alt={vehicleName(offer.brand_ar, offer.model_ar)}
            fill
            sizes="(max-width: 1023px) 236px, 290px"
            style={{ objectFit: "cover" }}
          />
        ) : (
          <BodyArt body={offer.body} className="pkg-art" />
        )}
      </span>{" "}
      <span className="pkg-body">
        <span className="pkg-hd">
          <span className="pkg-name">{offer.title}</span>{" "}
          <span className="pkg-years">{formatYearRange(offer.year_from, offer.year_to)}</span>
        </span>{" "}
        <span className="pkg-incl">{includesLine}</span>{" "}
        <TasfiyaCardPrice slug={offer.slug} base={offer.prices} />
      </span>
    </Link>
  );
}
