import type { Metadata } from "next";
import { FaqList } from "@/components/home/FaqSection";
import { KeysOrderForm } from "@/components/keys/KeysOrderForm";
import { AppBar } from "@/components/shell/AppBar";
import { Corners } from "@/components/ui/Corners";
import { Icon } from "@/components/ui/Icon";
import { LivePrice } from "@/components/ui/LivePrice";
import { CENTER } from "@/lib/center-info";
import { getKeyPackage, keyPackagePriceKey, listEnabledVehicles, listFaq, listKeyFulfillment, listKeyTypes } from "@/lib/data";

const TITLE = `مفاتيح سيارات جديدة مع البرمجة في ${CENTER.city}`;
const DESCRIPTION = `مفتاحين جديدين مع برمجتهن لسيارتك بسعر موحد، والنوع حسب سيارتك: بصمة أو عادي. تركيب وبرمجة في ${CENTER.legalName}، أو توصيل فقط بدون برمجة.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "ar_SA",
    siteName: CENTER.nameAr,
    title: `${TITLE} — ${CENTER.nameAr}`,
    description: DESCRIPTION,
    images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630, alt: `${CENTER.nameAr}: ${CENTER.tagline}` }],
  },
};

/**
 * متجر المفاتيح: باقة واحدة واضحة — مفتاحين جديدين مع برمجتهن بسعر موحد، والنوع حسب السيارة.
 * السيارات المفعّلة من src/data/vehicles، وغيرها «سيارتك مو في القائمة؟» ونأكد التوفر.
 */
export default async function KeysPage() {
  const [pkg, types, fulfillment, vehicles, faq] = await Promise.all([
    getKeyPackage(),
    listKeyTypes(),
    listKeyFulfillment(),
    listEnabledVehicles(),
    listFaq("keys"),
  ]);

  return (
    <>
      <AppBar title="متجر المفاتيح" titleAs="div" />
      <main className="screen has-actionbar">
        <section className="steel keys-hero" aria-labelledby="keys-title">
          <div className="page narrow">
            <h1 id="keys-title" className="keys-title">
              مفاتيح جديدة لسيارتك
            </h1>
            <div className="blueprint keys-pkg">
              <Corners />
              <span className="keypkg-ic">
                <Icon name="key" size={24} />
              </span>
              <div>
                <p className="keys-pkg-name">
                  {pkg.name} — <LivePrice priceKey={keyPackagePriceKey(pkg.slug)} base={pkg.price} className="keypkg-price" />
                </p>
                <p className="keys-pkg-type">{pkg.type_line}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="page narrow" aria-labelledby="keys-faq-title" style={{ marginTop: 22 }}>
          <h2 id="keys-faq-title" className="sr-only">
            أسئلة عن الباقة
          </h2>
          <FaqList items={faq} />
        </section>

        <h2 className="page narrow sec-title" style={{ marginTop: 26 }}>
          اطلب مفتاحك
        </h2>
        <KeysOrderForm pkg={pkg} types={types} fulfillment={fulfillment} vehicles={vehicles} />
      </main>
    </>
  );
}
