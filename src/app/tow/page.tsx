import type { Metadata } from "next";
import { TowForm } from "@/components/requests/TowForm";
import { AppBar } from "@/components/shell/AppBar";
import { CENTER } from "@/lib/center-info";
import { listVehicles } from "@/lib/data";

export const metadata: Metadata = {
  title: "طلب سطحة",
  description: `سطحة من ${CENTER.legalName} لتعطل التشغيل والأعطال الكهربائية في ${CENTER.city}، ومجانية عند موافقتك على السعر.`,
};

export default async function TowPage() {
  const vehicles = await listVehicles();
  return (
    <>
      <AppBar title="طلب سطحة" />
      <main className="screen has-actionbar">
        <TowForm vehicles={vehicles} />
      </main>
    </>
  );
}
