"use client";

import Link from "next/link";
import { useMemo } from "react";
import { normalizeArabic } from "@/lib/arabic-text";
import type { PartPriceRow, PartsPricing } from "@/lib/db/admin/prices";
import { DataTable, type DataTableColumn } from "../kit/DataTable";
import { EmptyState } from "../kit/EmptyState";
import { useAdminHref } from "../shell/AdminHref";
import { PriceCellEditor } from "./PriceCellEditor";

/**
 * جدول أسعار القطع (برومت v3.0 §5.4): كل قطعة بصف، وعمود لكل جودة فيه السعر العام والضمان والتوفر
 * وزر «عدّل». التصفية بالنظام، والبحث بالاسم والمرادفات، واسم القطعة يفتح صفحتها (التخصيصات والسجل).
 */
export function PartsPricingTable({ pricing }: { pricing: PartsPricing }) {
  const href = useAdminHref();
  const columns = useMemo<DataTableColumn<PartPriceRow>[]>(
    () => [
      {
        key: "name",
        header: "القطعة",
        card: "title",
        sortValue: (r) => r.name,
        cell: (r) => (
          <>
            <Link href={href(`/prices/parts/${r.part_key}`)} className="adm-pr-link">
              {r.name}
            </Link>
            <span className="adm-pc-sub">{r.category_name}</span>
          </>
        ),
      },
      ...pricing.grades.map<DataTableColumn<PartPriceRow>>((g) => ({
        key: `grade-${g.key}`,
        header: g.name,
        card: "meta",
        cell: (r) => (
          <PriceCellEditor
            compact
            target={{ item_type: "part", item_ref: r.part_key, grade: g.key, generation_id: null }}
            label={`${r.name} · ${g.name}`}
            current={r.cells[g.key]}
            defaultWarranty={r.cells[g.key].default_warranty}
            fields={{ warranty: true, availability: true }}
            extraNote={r.cells[g.key].overrides > 0 ? `${r.cells[g.key].overrides} تخصيص للأجيال` : null}
          />
        ),
      })),
    ],
    [href, pricing.grades],
  );

  return (
    <DataTable
      id="prices-parts"
      caption="أسعار القطع"
      rows={pricing.rows}
      rowKey={(r) => r.part_key}
      columns={columns}
      filters={[
        {
          key: "system",
          label: "النظام",
          chips: pricing.systems.map((s) => ({ key: s.key, label: s.name, test: (r: PartPriceRow) => r.system === s.key })),
        },
      ]}
      search={{
        label: "ابحث عن قطعة",
        placeholder: "دينمو، بواجي، مساعدات…",
        match: (r, q) => [r.name, r.category_name, ...r.synonyms].some((s) => normalizeArabic(s).includes(q)),
      }}
      empty={
        <EmptyState icon="tag" title="ما فيه قطع في الكتالوج">
          القطع تنضاف من «الكتالوج»، وبعدها تتسعّر هنا: السعر العام لكل جودة، ثم تخصيص جيل عند الحاجة.
        </EmptyState>
      }
      emptyFiltered={<EmptyState icon="search" compact title="ما لقينا قطعة بهذا الاسم">غيّر كلمة البحث أو اختر «الكل».</EmptyState>}
    />
  );
}
