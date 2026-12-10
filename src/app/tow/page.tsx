import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { TowForm } from "@/components/requests/TowForm";
import { PageHead } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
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
    <>
      <TopBar back="/" />
      <PageTransition>
        <main id="main" className="screen has-actionbar">
          <PageHead title="طلب سطحة" className="page narrow" />
          <TowForm catalog={catalog} towPolicy={site.tow_policy} />
        </main>
      </PageTransition>
    </>
  );
}
