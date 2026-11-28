import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { FaqList } from "@/components/home/FaqSection";
import { KeysOrderForm } from "@/components/keys/KeysOrderForm";
import { AppBar } from "@/components/shell/AppBar";
import { Icon } from "@/components/ui/Icon";
import { LivePrice } from "@/components/ui/LivePrice";
import { CENTER } from "@/lib/center-info";
import { getKeyPackage, keyPackagePriceKey, listEnabledVehicles, listFaq, listKeyFulfillment, listKeyTypes } from "@/lib/data";
import { PageTransition } from "@/components/shell/PageTransition";

const TITLE = `مفاتيح سيارات جديدة مع البرمجة في ${CENTER.city}`;
const DESCRIPTION = `مفتاحين جديدين مع برمجتهن لسيارتك بسعر موحد، والنوع حسب سيارتك: بصمة أو عادي. تركيب وبرمجة في ${CENTER.legalName}، أو توصيل فقط بدون برمجة.`;

export const metadata: Metadata = pageMetadata({ title: TITLE, description: DESCRIPTION, path: "/keys" });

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
    <PageTransition>
      <AppBar title="متجر المفاتيح" titleAs="div" />
      <main id="main" className="screen has-actionbar">
        <div className="page narrow">
          <section className="steel block keys-hero" aria-labelledby="keys-title">
            <h1 id="keys-title" className="keys-title">
              مفاتيح جديدة لسيارتك
            </h1>
            <div className="cell keys-pkg">
              <span className="tile-ic">
                <Icon name="key" size={22} strokeWidth={1.75} />
              </span>
              <div>
                <p className="keys-pkg-name">
                  {pkg.name}{" "}
                  {/* الشرطة تنزل مع السعر إذا انكسر السطر، ولا تبقى معلّقة آخره */}
                  <span className="whitespace-nowrap">
                    — <LivePrice priceKey={keyPackagePriceKey(pkg.slug)} base={pkg.price} className="keypkg-price" />
                  </span>
                </p>
                <p className="keys-pkg-type">{pkg.type_line}</p>
              </div>
            </div>
          </section>
        </div>

        <section className="page narrow" aria-labelledby="keys-faq-title" style={{ marginTop: 14 }}>
          <h2 id="keys-faq-title" className="sr-only">
            أسئلة عن الباقة
          </h2>
          <FaqList items={faq} />
        </section>

        <h2 className="page narrow sec-title" style={{ marginTop: 28 }}>
          اطلب مفتاحك
        </h2>
        <KeysOrderForm pkg={pkg} types={types} fulfillment={fulfillment} vehicles={vehicles} />
      </main>
    </PageTransition>
  );
}
