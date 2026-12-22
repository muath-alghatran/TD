import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { priceOrPending, vatNoteNow } from "@/components/requests/price-text";
import { deadlineSettingsFrom } from "@/components/requests/reply-promise";
import { TowForm, type TowBandOption } from "@/components/requests/TowForm";
import { PageHead } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { CENTER } from "@/lib/center-info";
import { getPublicSettings, getSite, getVehicleCatalog, listPrices, towScopeLine } from "@/lib/data";
import { generalPrice } from "@/lib/db/prices/resolve";
import { PageTransition } from "@/components/shell/PageTransition";

export const metadata: Metadata = pageMetadata({
  title: "طلب سطحة",
  description: `سطحة من ${CENTER.legalName} ${CENTER.towScope} في ${CENTER.city}. ${CENTER.towPolicy}.`,
  path: "/tow",
});

/**
 * طلب السطحة. قيمتها من شرائح المسافة التي يضعها القائد (الإعداد tow_bands) بأسعارها من جدول الأسعار
 * (برومت v3.0 §4.2): داخل المدينة ثم خارجها بترتيب المسافة، وما لا سعر له وما بلا شرائح «السعر بعد التأكيد».
 */
export default async function TowPage() {
  const [site, catalog, settings] = await Promise.all([getSite(), getVehicleCatalog(), getPublicSettings()]);
  const towBands = [...settings.tow_bands].sort((a, b) => (a.scope === b.scope ? a.km_from - b.km_from : a.scope === "inside" ? -1 : 1));
  const prices = towBands.length > 0 ? await listPrices({ item_type: "tow", item_refs: towBands.map((b) => b.key), generation_ids: [] }) : [];
  const vat = vatNoteNow(settings.vat);
  const bands: TowBandOption[] = towBands.map((b) => {
    const price = generalPrice(prices, "tow", b.key, null)?.price ?? null;
    return { key: b.key, label: b.label, scope: b.scope, price: priceOrPending(price), priceNote: price === null ? null : vat };
  });
  return (
    <>
      <TopBar back="/" />
      <PageTransition>
        <main id="main" className="screen has-actionbar">
          <PageHead title="طلب سطحة" className="page narrow" />
          <TowForm catalog={catalog} towPolicy={site.tow_policy} towScope={towScopeLine(site)} deadlines={deadlineSettingsFrom(settings)} bands={bands} />
        </main>
      </PageTransition>
    </>
  );
}
