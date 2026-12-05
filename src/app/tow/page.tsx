import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { TowForm } from "@/components/requests/TowForm";
import { AppBar } from "@/components/shell/AppBar";
import { CENTER } from "@/lib/center-info";
import { getSite, getVehicleCatalog } from "@/lib/data";
import { PageTransition } from "@/components/shell/PageTransition";

export const metadata: Metadata = pageMetadata({
  title: "طلب سطحة",
  description: `سطحة من ${CENTER.legalName} لتعطل التشغيل والأعطال الكهربائية في ${CENTER.city}. ${CENTER.towPolicy}.`,
  path: "/tow",
});

export default async function TowPage() {
  const [site, catalog] = await Promise.all([getSite(), getVehicleCatalog()]);
  return (
    <PageTransition>
      <AppBar title="طلب سطحة" />
      <main id="main" className="screen has-actionbar">
        <TowForm catalog={catalog} towPolicy={site.tow_policy} />
      </main>
    </PageTransition>
  );
}
