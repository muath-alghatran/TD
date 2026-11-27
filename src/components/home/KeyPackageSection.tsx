import Link from "next/link";
import { Corners } from "@/components/ui/Corners";
import { Icon } from "@/components/ui/Icon";
import { LivePrice } from "@/components/ui/LivePrice";
import { keyPackagePriceKey, type KeyPackageRow } from "@/lib/data/keys";

/** قسم الباقة: «مفتاحين مع البرمجة — 700 ر.س»، وسطر النوع، وزر «اطلب مفتاحك» — اللمسة الجريئة في الرئيسية */
export function KeyPackageSection({ pkg }: { pkg: KeyPackageRow }) {
  return (
    <section className="page" aria-labelledby="keypkg-title">
      <div className="steel blueprint keypkg">
        <Corners />
        <span className="keypkg-ic">
          <Icon name="key" size={26} />
        </span>
        <div className="keypkg-body">
          <p className="keypkg-kicker">متجر المفاتيح</p>
          <h2 id="keypkg-title" className="keypkg-title">
            {pkg.name} — <LivePrice priceKey={keyPackagePriceKey(pkg.slug)} base={pkg.price} className="keypkg-price" />
          </h2>
          <p className="keypkg-type">{pkg.type_line}</p>
        </div>
        <Link href="/keys" className="btn btn-primary btn-lg keypkg-cta">
          اطلب مفتاحك
          <Icon name="chevronLeft" size={18} />
        </Link>
      </div>
    </section>
  );
}
