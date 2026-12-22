import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { PriceRequests } from "@/components/admin/prices/PriceRequests";
import { requireSection } from "@/components/admin/shell/guard";
import { getPublicSettings } from "@/lib/data";
import { loadPriceRequests } from "@/lib/db/admin/prices";
import { dbDriver } from "@/lib/db/driver";

export const metadata: Metadata = { title: "طلبات التسعير" };

/** طلبات التسعير (برومت v3.0 §5.4): البنود بلا سعر من الطلبات، بالأقرب موعداً لوعد الرد أولاً */
export default async function PricesRequestsPage() {
  const { db } = await requireSection("prices");
  const settings = await getPublicSettings();
  const requests = await loadPriceRequests(db, settings);
  return (
    <>
      <PageHeader
        title="طلبات التسعير"
        description="بنود في طلبات العملاء بلا سعر، مرتبة بالوقت الباقي لوعد الرد. سعّر البند لهذه السيارة أو عاماً ليتحدد مرة، أو لهذا الطلب فقط."
      />
      <PriceRequests requests={requests} driver={dbDriver()} />
    </>
  );
}
