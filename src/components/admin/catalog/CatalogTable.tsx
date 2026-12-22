"use client";

import { useMemo } from "react";
import type { CatalogRow } from "@/lib/db/admin/catalog";
import { fieldOf, resourceByKey, type ResourceDef } from "@/lib/validation/admin/catalog";
import { Chip } from "../kit/Chip";
import { DataTable, type DataTableColumn } from "../kit/DataTable";
import { EmptyState } from "../kit/EmptyState";
import { displayValue, type OptionsBySource } from "./format";

/**
 * جدول صفوف مورد في الكتالوج (صفحة واحدة من الخادم): العنوان رابط لصفحة الصف، وأعمدة المورد من مواصفته،
 * وشارة النشر. البحث والمرشحات والصفحات في الخادم (CatalogFilters)، والجدول يرتّب صفحته بالضغط على الترويسة.
 */
export function CatalogTable({
  resourceKey,
  rows,
  options,
  filtered,
}: {
  resourceKey: string;
  rows: readonly CatalogRow[];
  options: OptionsBySource;
  /** بحث أو مرشح فعّال: الفراغ يعني «ما لقينا» لا «ما فيه شيء» */
  filtered: boolean;
}) {
  const resource = resourceByKey(resourceKey) as ResourceDef;
  const columns = useMemo<DataTableColumn<CatalogRow>[]>(() => {
    const titleField = fieldOf(resource, resource.title);
    const cols: DataTableColumn<CatalogRow>[] = [
      {
        key: "title",
        header: titleField?.label ?? "الاسم",
        card: "title",
        sortValue: (r) => String(r[resource.title] ?? ""),
        cell: (r) => (
          <>
            <strong>{titleField ? displayValue(titleField, r[resource.title], options) : String(r[resource.title] ?? "")}</strong>
            {resource.title !== resource.pk ? <span className="adm-pc-sub adm-cat-key">{String(r[resource.pk] ?? "")}</span> : null}
          </>
        ),
      },
    ];
    for (const key of resource.columns) {
      const field = fieldOf(resource, key);
      if (!field) continue;
      const numeric = field.kind === "int";
      cols.push({
        key,
        header: field.label,
        card: "meta",
        numeric,
        sortValue: (r) => (typeof r[key] === "number" ? (r[key] as number) : displayValue(field, r[key], options)),
        cell: (r) => (field.ltr ? <bdi dir="ltr">{displayValue(field, r[key], options)}</bdi> : displayValue(field, r[key], options)),
      });
    }
    if (resource.status) {
      const status = resource.status;
      cols.push({
        key: "status",
        header: "الحالة",
        card: "badge",
        sortValue: (r) => (r[status] === true ? 1 : 0),
        cell: (r) => (r[status] === true ? <Chip tone="ok">{status === "enabled" ? "مفعّل" : "منشور"}</Chip> : <Chip tone="outline">{status === "enabled" ? "معطّل" : "غير منشور"}</Chip>),
      });
    }
    return cols;
  }, [resource, options]);

  return (
    <DataTable
      id={`catalog-${resource.key}`}
      caption={resource.label}
      rows={rows}
      rowKey={(r) => String(r[resource.pk])}
      columns={columns}
      views={false}
      rowHref={(r) => `/catalog/${resource.key}/${encodeURIComponent(String(r[resource.pk]))}`}
      rowLabel={(r) => String(r[resource.title] ?? r[resource.pk])}
      empty={
        filtered ? (
          <EmptyState icon="search" compact title="ما لقينا شيء بهذا البحث">
            غيّر كلمة البحث أو امسح المرشحات.
          </EmptyState>
        ) : (
          <EmptyState icon="package" compact title={`ما فيه ${resource.label} بعد`}>
            {resource.canCreate ? `اضغط «أضف ${resource.singular}» وبعد الحفظ يوصل الموقع خلال ثوانٍ.` : "بيانات هذا القسم من الكود، وتظهر هنا حين تُحمَّل القاعدة."}
          </EmptyState>
        )
      }
    />
  );
}
