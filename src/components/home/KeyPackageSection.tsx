import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { LivePrice } from "@/components/ui/LivePrice";
import { keyPackagePriceKey, type KeyPackageRow } from "@/lib/data/keys";
import { WireNode } from "./WireNode";

/** رسمة مفتاحين خطية خافتة في طرف البلوك — زخرفية، لا تلمس النص */
function KeysArt() {
  return (
    <svg
      className="keypkg-art"
      viewBox="0 0 104 132"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g transform="rotate(12 70 66)">
        <rect x="50" y="24" width="42" height="86" rx="17" fill="var(--bg)" />
        <path d="M63 24a8 8 0 0 1 16 0" />
        <circle cx="71" cy="48" r="5.5" />
        <circle cx="71" cy="68" r="5.5" />
        <circle cx="71" cy="88" r="5.5" />
      </g>
      <g transform="rotate(-10 36 70)">
        <rect x="14" y="28" width="42" height="86" rx="17" fill="var(--bg)" />
        <path d="M27 28a8 8 0 0 1 16 0" />
        <circle cx="35" cy="52" r="5.5" />
        <circle cx="35" cy="72" r="5.5" />
        <circle cx="35" cy="92" r="5.5" />
      </g>
    </svg>
  );
}

/**
 * شريط المفاتيح (docs/brief-v1.2.md §4.11) — اللمسة الجريئة في الرئيسية: «متجر المفاتيح»،
 * واسم الباقة، والسعر بالأرقام الكبيرة (من اللوحة التجريبية إن عُدّل)، وسطر النوع، وزر «اطلب مفتاحك».
 */
export function KeyPackageSection({ pkg }: { pkg: KeyPackageRow }) {
  return (
    <section className="page home-sec keypkg-sec" aria-labelledby="keypkg-title">
      <WireNode kind="ring" />
      <div className="steel block keypkg" data-reveal>
        <KeysArt />
        <p className="keypkg-kicker">متجر المفاتيح</p>
        <h2 id="keypkg-title" className="keypkg-title">
          {pkg.name}
        </h2>
        <p className="keypkg-price-row">
          <LivePrice priceKey={keyPackagePriceKey(pkg.slug)} base={pkg.price} className="keypkg-num" />
        </p>
        <p className="keypkg-type">{pkg.type_line}</p>
        <Link href="/keys" className="btn btn-primary keypkg-cta">
          اطلب مفتاحك
          <Icon name="chevronLeft" size={18} strokeWidth={2} />
        </Link>
      </div>
    </section>
  );
}
