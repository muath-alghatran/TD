import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { GarageScreen } from "@/components/garage/GarageScreen";
import { TabBar } from "@/components/shell/TabBar";
import { TabHead } from "@/components/shell/TabHead";
import { listVehicles } from "@/lib/data";
import { PageTransition } from "@/components/shell/PageTransition";

export const metadata: Metadata = pageMetadata({
  title: "كراجي",
  description: "سياراتك المحفوظة في ترست درايف: تحددها مرة وحدة، ومنها تطلب القطعة أو تحجز موعدك.",
  path: "/garage",
  noindex: true,
});

export default async function GaragePage() {
  const vehicles = await listVehicles();
  return (
    <>
      <PageTransition>
        <main id="main" className="screen has-tabbar">
          <TabHead title="كراجي" narrow={false}>
            سياراتك المحفوظة — تحددها مرة وحدة، ولا نسألك عنها مرة ثانية.
          </TabHead>
          <div className="page">
            <GarageScreen vehicles={vehicles} />
          </div>
        </main>
      </PageTransition>
      <TabBar />
    </>
  );
}
