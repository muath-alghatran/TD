import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { MarginTable } from "@/components/admin/prices/MarginTable";
import { requireSection } from "@/components/admin/shell/guard";
import { loadMarginReport } from "@/lib/db/admin/prices";

export const metadata: Metadata = { title: "التكلفة والهامش" };

/** التكلفة والهامش (برومت v3.0 §5.4، للقائد وحده): سعر الشراء لكل بند والهامش مقابل السعر */
export default async function PricesCostsPage() {
  const { db } = await requireSection("prices");
  const report = await loadMarginReport(db);
  return (
    <>
      <PageHeader title="التكلفة والهامش" description="سعر الشراء يراه القائد وحده، ويُحسب منه هامش كل بند. المشرف ما يشوف سعر الشراء ولا هامشه، ويوصله تنبيه على البند قليل الهامش بدون رقمه." />
      <MarginTable report={report} />
    </>
  );
}
