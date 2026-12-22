"use client";

import { useMemo } from "react";
import type { LaborPriceRow, LaborPricing } from "@/lib/db/admin/prices";
import { Chip } from "../kit/Chip";
import { DataTable, type DataTableColumn } from "../kit/DataTable";
import { EmptyState } from "../kit/EmptyState";
import { GenerationOverrides } from "./GenerationOverrides";
import { PriceCellEditor } from "./PriceCellEditor";

const SPECIALTY: Record<string, string> = { alignment: "ميزان وعضلات", electrical: "كهرباء" };

/**
 * أسعار شغل اليد (برومت v3.0 §5.4): سعر لكل خدمة حجز (ومعها «أخرى») عام، وتخصيص لجيل سيارة يُفتح
 * تحت الصف. الخدمة بلا سعر تظهر للعميل «السعر بعد التأكيد».
 */
export function LaborPricingTable({ pricing }: { pricing: LaborPricing }) {
  const columns = useMemo<DataTableColumn<LaborPriceRow>[]>(
    () => [
      {
        key: "name",
        header: "الخدمة",
        card: "title",
        sortValue: (r) => r.name,
        cell: (r) => (
          <>
            <strong>{r.name}</strong>
            {!r.published ? <Chip tone="dashed">غير منشورة</Chip> : null}
          </>
        ),
      },
      { key: "specialty", header: "الخط", card: "sub", cell: (r) => (r.specialty ? SPECIALTY[r.specialty] : "—") },
      {
        key: "price",
        header: "السعر العام",
        card: "meta",
        cell: (r) => (
          <PriceCellEditor
            compact
            target={{ item_type: "labor", item_ref: r.slug, grade: null, generation_id: null }}
            label={r.name}
            current={r.cell}
            fields={{ warranty: false, availability: false }}
            extraNote={r.overrides.length > 0 ? `${r.overrides.length} تخصيص للأجيال` : null}
          />
        ),
      },
    ],
    [],
  );
  return (
    <DataTable
      id="prices-labor"
      caption="أسعار شغل اليد"
      rows={pricing.rows}
      rowKey={(r) => r.slug}
      columns={columns}
      expand={(r) => <GenerationOverrides itemType="labor" itemRef={r.slug} label={r.name} grades={[]} overrides={r.overrides} vehicles={pricing.vehicles} />}
      empty={
        <EmptyState icon="wrench" title="ما فيه خدمات حجز">
          الخدمات تنضاف من «الكتالوج»، وبعدها تتسعّر هنا.
        </EmptyState>
      }
    />
  );
}
