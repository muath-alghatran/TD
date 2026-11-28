import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { TowForm } from "@/components/requests/TowForm";
import { AppBar } from "@/components/shell/AppBar";
import { CENTER } from "@/lib/center-info";
import { listVehicles } from "@/lib/data";
import { PageTransition } from "@/components/shell/PageTransition";

export const metadata: Metadata = pageMetadata({
  title: "طلب سطحة",
  description: `سطحة من ${CENTER.legalName} لتعطل التشغيل والأعطال الكهربائية في ${CENTER.city}، ومجانية عند موافقتك على السعر.`,
  path: "/tow",
});

export default async function TowPage() {
  const vehicles = await listVehicles();
  return (
    <PageTransition>
      <AppBar title="طلب سطحة" />
      <main id="main" className="screen has-actionbar">
        <TowForm vehicles={vehicles} />
      </main>
    </PageTransition>
  );
}
