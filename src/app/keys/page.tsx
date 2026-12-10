import type { Metadata } from "next";
import { FaqList } from "@/components/home/FaqSection";
import { KeysStore, type KeySetOption } from "@/components/keys/KeysStore";
import { BackRow } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { PageTransition } from "@/components/shell/PageTransition";
import { Icon } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";
import {
  KEY_SET_ALSO,
  KEY_SET_FULFILLMENT,
  KEY_SET_LINE,
  KEY_SET_NAMES,
  PRICE_AFTER_CONFIRM,
  getVehicleCatalog,
  listFaq,
  listKeySets,
  type KeySetType,
} from "@/lib/data";
import { monthsWord } from "@/lib/format";
import { formatSar } from "@/lib/money";
import { pageMetadata } from "@/lib/seo";
import "@/components/keys/keys.css";

const TITLE = `أطقم مفاتيح السيارات مع البرمجة في ${CENTER.city}`;
const DESCRIPTION = `طقم مفاتيح لسيارتك: مفتاحان مع البرمجة في ${CENTER.legalName}، والنوع حسب سيارتك: بصمة أو عادي. اختر سيارتك وشوف أطقمها، والسعر بعد التأكيد.`;

export const metadata: Metadata = pageMetadata({ title: TITLE, description: DESCRIPTION, path: "/keys" });

const KEY_TYPES: readonly KeySetType[] = ["smart", "remote"];

/** السعر نصاً: المبلغ حين يعبّيه المالك، وإلا «السعر بعد التأكيد» */
function priceText(price: number | null): string {
  return price === null ? PRICE_AFTER_CONFIRM : `${formatSar(price)} ر.س`;
}

/**
 * متجر المفاتيح (برومت v2.0، القسم 6): يبدأ بالسيارة وينتهي بطقم مفاتيحها. الأطقم من جدول
 * key_sets لكل جيل، وصورها وأسعارها ومدد ضمانها يعبّيها المالك من لوحة التحكم.
 */
export default async function KeysPage() {
  const [rows, catalog, faq] = await Promise.all([listKeySets(), getVehicleCatalog(), listFaq("keys")]);

  const sets: KeySetOption[] = rows.map((k) => ({
    id: k.id,
    generation_id: k.generation_id,
    key_type: k.key_type,
    name: k.name,
    also: KEY_SET_ALSO[k.key_type],
    image_url: k.image_url,
    price: priceText(k.price),
    warranty: k.warranty_months === null ? null : `ضمان ${monthsWord(k.warranty_months)}`,
  }));
  const generic = KEY_TYPES.map((type) => ({
    key_type: type,
    name: KEY_SET_NAMES[type],
    also: KEY_SET_ALSO[type],
    image_url: null,
    price: PRICE_AFTER_CONFIRM,
    warranty: null,
  }));

  return (
    <>
      <TopBar back="/" />
      <PageTransition>
        <BackRow label="متجر المفاتيح" />
        <main id="main" className="screen has-actionbar">
          <div className="page narrow">
            <section className="steel block keys-hero" aria-labelledby="keys-title">
              <h1 id="keys-title" className="keys-title">
                طقم مفاتيح لسيارتك
              </h1>
              <div className="cell keys-pkg">
                <span className="tile-ic">
                  <Icon name="key" size={22} strokeWidth={1.75} />
                </span>
                <div>
                  <p className="keys-pkg-name">{KEY_SET_LINE}</p>
                  <p className="keys-pkg-type">
                    {KEY_SET_FULFILLMENT}، والنوع حسب سيارتك: بصمة أو عادي
                  </p>
                </div>
              </div>
            </section>
          </div>

          <KeysStore sets={sets} generic={generic} priceNote={PRICE_AFTER_CONFIRM} catalog={catalog}>
            <section className="form-block" aria-labelledby="keys-faq-title">
              <h2 id="keys-faq-title" className="sr-only">
                أسئلة عن أطقم المفاتيح
              </h2>
              <FaqList items={faq} />
            </section>
          </KeysStore>
        </main>
      </PageTransition>
    </>
  );
}
