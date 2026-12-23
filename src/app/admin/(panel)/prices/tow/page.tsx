import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { TowBands } from "@/components/admin/prices/TowBands";
import { requireSection } from "@/components/admin/shell/guard";
import { loadTowPricing } from "@/lib/db/admin/prices";

export const metadata: Metadata = { title: "أسعار السطحة" };

/** السطحة (برومت v3.0 §5.4): الشرائح حسب المسافة داخل المدينة وخارجها، وسعر كل شريحة */
export default async function PricesTowPage() {
  const { db } = await requireSection("prices");
  const pricing = await loadTowPricing(db);
  return (
    <>
      <PageHeader
        title="أسعار السطحة"
        description="الشرائح حسب المسافة داخل المدينة وخارجها، وسعر كل شريحة."
      />
      <TowBands pricing={pricing} />
    </>
  );
}
