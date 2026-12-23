import type { Metadata } from "next";
import { FaqList } from "@/components/home/FaqSection";
import { KeysStore, type KeySetOption } from "@/components/keys/KeysStore";
import { CHOOSE_VEHICLE_TEXT, priceOrPending, vatNoteNow } from "@/components/requests/price-text";
import { deadlineSettingsFrom } from "@/components/requests/reply-promise";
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
  getPublicSettings,
  getVehicleCatalog,
  listFaq,
  listKeySets,
  type KeySetType,
} from "@/lib/data";
import { monthsWord } from "@/lib/format";
import { pageMetadata } from "@/lib/seo";

const TITLE = `أطقم مفاتيح السيارات مع البرمجة في ${CENTER.city}`;
const DESCRIPTION = `طقم مفاتيح لسيارتك: مفتاحان مع البرمجة في ${CENTER.legalName}، والنوع حسب سيارتك: بصمة أو عادي. اختر سيارتك وشوف أطقمها.`;

export const metadata: Metadata = pageMetadata({ title: TITLE, description: DESCRIPTION, path: "/keys" });

const KEY_TYPES: readonly KeySetType[] = ["smart", "remote"];

/**
 * متجر المفاتيح (برومت v2.0، القسم 6): يبدأ بالسيارة وينتهي بطقم مفاتيحها. الأطقم من جدول
 * key_sets لكل جيل، وسعر كل طقم ومدة ضمانه من جدول الأسعار الذي يضعه القائد (برومت v3.0 §4.2): السعر
 * نهائي للعميل، ومعه «شامل الضريبة» ما دام التسجيل سارياً، وما لا سعر له «السعر بعد التأكيد».
 */
export default async function KeysPage() {
  const [rows, catalog, faq, settings] = await Promise.all([listKeySets(), getVehicleCatalog(), listFaq("keys"), getPublicSettings()]);
  const vat = vatNoteNow(settings.vat);

  const sets: KeySetOption[] = rows.map((k) => ({
    id: k.id,
    generation_id: k.generation_id,
    key_type: k.key_type,
    name: k.name,
    also: KEY_SET_ALSO[k.key_type],
    image_url: k.image_url,
    price: priceOrPending(k.price),
    priceNote: k.price === null ? null : vat,
    warranty: k.warranty_months === null ? null : `ضمان ${monthsWord(k.warranty_months)}`,
  }));
  // قبل اختيار السيارة: «اختر سيارتك لعرض السعر» متى وُجد سعر لأي طقم، وإلا النص الموحد كما كان
  const genericPrice = rows.some((k) => k.price !== null) ? CHOOSE_VEHICLE_TEXT : PRICE_AFTER_CONFIRM;
  const generic = KEY_TYPES.map((type) => ({
    key_type: type,
    name: KEY_SET_NAMES[type],
    also: KEY_SET_ALSO[type],
    image_url: null,
    price: genericPrice,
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

          <KeysStore sets={sets} generic={generic} priceNote={PRICE_AFTER_CONFIRM} catalog={catalog} deadlines={deadlineSettingsFrom(settings)}>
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
