"use client";

import { useMemo } from "react";
import { normalizeArabic } from "@/lib/arabic-text";
import type { KeySetPriceRow, KeysTasfiyaPricing, TasfiyaPriceRow } from "@/lib/db/admin/prices";
import { Chip } from "../kit/Chip";
import { DataTable, type DataTableColumn } from "../kit/DataTable";
import { DetailSection } from "../kit/DetailLayout";
import { EmptyState } from "../kit/EmptyState";
import { KEY_TYPE_LABELS } from "./format";
import { PriceCellEditor } from "./PriceCellEditor";

/**
 * المفاتيح والتصفية (برومت v3.0 §5.4): سعر كل طقم مفاتيح (مفتاحان مع البرمجة في المركز، والطقم لجيله
 * فسعره عام)، وسعر كل عرض تصفية لكل جودة (قطع جديدة + شغل يد). بلا سعر = «السعر بعد التأكيد».
 */
export function KeysTasfiyaTables({ pricing }: { pricing: KeysTasfiyaPricing }) {
  const keyColumns = useMemo<DataTableColumn<KeySetPriceRow>[]>(
    () => [
      {
        key: "name",
        header: "الطقم",
        card: "title",
        sortValue: (r) => r.name,
        cell: (r) => (
          <>
            <strong>{r.name}</strong>
            <span className="adm-pc-sub">
              {r.vehicle_name} {r.generation_name}
            </span>
            {!r.published ? <Chip tone="dashed">غير منشور</Chip> : null}
          </>
        ),
      },
      { key: "type", header: "النوع", card: "badge", cell: (r) => <Chip tone="outline">{KEY_TYPE_LABELS[r.key_type]}</Chip> },
      {
        key: "price",
        header: "السعر",
        card: "meta",
        cell: (r) => (
          <PriceCellEditor
            compact
            target={{ item_type: "key_set", item_ref: r.id, grade: null, generation_id: null }}
            label={r.name}
            current={r.cell}
            fields={{ warranty: false, availability: false }}
          />
        ),
      },
    ],
    [],
  );

  const offerColumns = useMemo<DataTableColumn<TasfiyaPriceRow>[]>(
    () => [
      {
        key: "title",
        header: "العرض",
        card: "title",
        sortValue: (r) => r.title,
        cell: (r) => (
          <>
            <strong>{r.title}</strong>
            <span className="adm-pc-sub">
              {r.vehicle_name} {r.year_from}-{r.year_to}
            </span>
            {!r.published ? <Chip tone="dashed">غير منشور</Chip> : null}
          </>
        ),
      },
      ...pricing.grades.map<DataTableColumn<TasfiyaPriceRow>>((g) => ({
        key: `grade-${g.key}`,
        header: g.name,
        card: "meta",
        cell: (r) => (
          <PriceCellEditor
            compact
            target={{ item_type: "tasfiya", item_ref: r.slug, grade: g.key, generation_id: null }}
            label={`${r.title} · ${g.name}`}
            current={r.cells[g.key]}
            fields={{ warranty: false, availability: false }}
          />
        ),
      })),
    ],
    [pricing.grades],
  );

  return (
    <>
      <DetailSection title="طقم المفاتيح">
        <DataTable
          id="prices-keys"
          caption="أسعار أطقم المفاتيح"
          rows={pricing.keySets}
          rowKey={(r) => r.id}
          columns={keyColumns}
          filters={[
            {
              key: "type",
              label: "النوع",
              chips: [
                { key: "smart", label: "بصمة", test: (r) => r.key_type === "smart" },
                { key: "remote", label: "عادي", test: (r) => r.key_type === "remote" },
              ],
            },
          ]}
          search={{
            label: "ابحث عن سيارة",
            placeholder: "كامري، لاندكروزر…",
            match: (r, q) => normalizeArabic(`${r.vehicle_name} ${r.generation_name} ${r.name}`).includes(q) || r.vehicle_name_en.toLowerCase().includes(q.toLowerCase()),
          }}
          empty={
            <EmptyState icon="key" title="ما فيه أطقم مفاتيح">
              الأطقم تنضاف من «الكتالوج» لكل جيل سيارة، وبعدها تتسعّر هنا.
            </EmptyState>
          }
        />
      </DetailSection>
      <DetailSection title="عروض التصفية">
        <DataTable
          id="prices-tasfiya"
          caption="أسعار عروض التصفية"
          rows={pricing.offers}
          rowKey={(r) => r.slug}
          columns={offerColumns}
          empty={
            <EmptyState icon="tag" title="ما فيه عروض تصفية">
              العرض ينضاف من «الكتالوج» لموديل محدد، وبعدها يتسعّر هنا لكل جودة.
            </EmptyState>
          }
        />
      </DetailSection>
    </>
  );
}
