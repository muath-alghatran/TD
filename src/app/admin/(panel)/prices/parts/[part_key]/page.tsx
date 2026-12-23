import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DetailSection } from "@/components/admin/kit/DetailLayout";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { GenerationOverrides } from "@/components/admin/prices/GenerationOverrides";
import { PriceHistoryList } from "@/components/admin/prices/PartHistory";
import { PriceCellEditor } from "@/components/admin/prices/PriceCellEditor";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { loadPartPricing } from "@/lib/db/admin/prices";

export const metadata: Metadata = { title: "سعر قطعة" };

/** صفحة القطعة: السعر العام لكل جودة، وتخصيصات الأجيال، وسجل التغييرات بالقديم والجديد والفاعل */
export default async function PartPricePage({ params }: { params: Promise<{ part_key: string }> }) {
  const { db } = await requireSection("prices");
  const { part_key } = await params;
  const detail = await loadPartPricing(db, decodeURIComponent(part_key));
  if (!detail) notFound();
  const { part, grades } = detail;
  return (
    <>
      <PageHeader
        title={part.name}
        description={[part.system_name, part.category_name].filter(Boolean).join(" · ")}
        back={{ href: adminHref("/prices"), label: "كل أسعار القطع" }}
      />
      <DetailSection title="السعر العام">
        <div className="adm-grade-grid">
          {grades.map((g) => (
            <div key={g.key} className="adm-grade-cell">
              <h3 className="adm-ov-title">{g.name}</h3>
              <PriceCellEditor
                target={{ item_type: "part", item_ref: part.key, grade: g.key, generation_id: null }}
                label={`${part.name} · ${g.name}`}
                current={detail.general[g.key]}
                defaultWarranty={detail.general[g.key].default_warranty}
                fields={{ warranty: true, availability: true }}
              />
            </div>
          ))}
        </div>
      </DetailSection>
      <DetailSection title="تخصيصات السيارات">
        <GenerationOverrides itemType="part" itemRef={part.key} label={part.name} grades={grades} overrides={detail.overrides} vehicles={detail.vehicles} />
      </DetailSection>
      <DetailSection title="سجل التغييرات">
        <PriceHistoryList history={detail.history} grades={grades} />
      </DetailSection>
    </>
  );
}
