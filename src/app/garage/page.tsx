import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { GarageScreen } from "@/components/garage/GarageScreen";
import { TabBar } from "@/components/shell/TabBar";
import { TabHead } from "@/components/shell/TabHead";
import { getDocumentContext, getVehicleCatalog } from "@/lib/data";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";

export const metadata: Metadata = pageMetadata({
  title: "كراجي",
  description: "سياراتك المحفوظة في ترست درايف: تحددها مرة وحدة، ومنها تطلب القطعة أو تحجز موعدك.",
  path: "/garage",
  noindex: true,
});

export default async function GaragePage() {
  const [catalog, documentContext] = await Promise.all([getVehicleCatalog(), getDocumentContext()]);
  return (
    <>
      <TopBar />
      <PageTransition>
        <main id="main" className="screen has-tabbar">
          <TabHead title="كراجي" narrow={false}>
            سياراتك المحفوظة — تحددها مرة وحدة، ولا نسألك عنها مرة ثانية.
          </TabHead>
          <div className="page">
            <GarageScreen catalog={catalog} documentContext={documentContext} />
          </div>
        </main>
      </PageTransition>
      <TabBar />
    </>
  );
}
