import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogForm } from "@/components/admin/catalog/CatalogForm";
import { rowTitle, type OptionsBySource } from "@/components/admin/catalog/format";
import { VersionHistory } from "@/components/admin/catalog/VersionHistory";
import { DetailSection, Facts } from "@/components/admin/kit/DetailLayout";
import { LockedValue } from "@/components/admin/kit/LockedValue";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { loadOptions, loadRow, loadRowVersions, shippingReadout, sourcesOf } from "@/lib/db/admin/catalog";
import { resourceByKey } from "@/lib/validation/admin/catalog";

export const metadata: Metadata = { title: "تعديل الكتالوج" };

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const SHIP_POLICY: Record<string, string> = {
  ship: "يُشحن طرداً أو نقل مدن بالوزن",
  ground_only: "خدمة برية فقط",
  freight: "نقل مدن دائماً",
  centre_only: "لا يُشحن: من المركز فقط",
};

/** صف في الكتالوج: النموذج، ولنوع القطعة أعمدة الشحن للقراءة فقط، وسجل الصف بنسخه السابقة */
export default async function CatalogRowPage({ params }: { params: Promise<{ resource: string; key: string }> }) {
  const { db } = await requireSection("catalog");
  const p = await params;
  const resource = resourceByKey(p.resource);
  if (!resource) notFound();
  const key = safeDecode(p.key);
  const row = await loadRow(db, resource, key);
  if (!row) notFound();
  const sources = sourcesOf(resource);
  // السجل يعرض أسماء خيارات الحقول نفسها
  const [options, versions] = await Promise.all([loadOptions(db, sources) as Promise<OptionsBySource>, loadRowVersions(db, resource, key)]);
  const name = rowTitle(resource, row, key);
  const ship = resource.key === "types" ? shippingReadout(row) : null;
  return (
    <>
      <PageHeader title={name} description={resource.note ?? resource.description} back={{ href: adminHref(`/catalog/${resource.key}`), label: resource.label }} />
      <DetailSection title="البيانات">
        <CatalogForm key={String(row.updated_at ?? "")} resourceKey={resource.key} mode="update" row={row} rowKey={key} options={options} />
      </DetailSection>
      {ship ? (
        <DetailSection
          title="الشحن (للقراءة فقط)"
          actions={
            <>
              <Link className="btn btn-ghost btn-sm" href={adminHref("/prices/fees")}>
                رسوم الشحن
              </Link>
              <Link className="btn btn-ghost btn-sm" href={adminHref("/settings")}>
                الإعدادات
              </Link>
            </>
          }
        >
          <Facts
            items={[
              { label: "سياسة الشحن", value: <LockedValue>{SHIP_POLICY[ship.ship_policy]}</LockedValue> },
              {
                label: "الكرتون الافتراضي",
                value: ship.default_box ? (
                  <LockedValue>
                    {ship.default_box.l}×{ship.default_box.w}×{ship.default_box.h} سم، {ship.default_box.weight_kg} كجم
                  </LockedValue>
                ) : (
                  <LockedValue>لم يُحدَّد بعد</LockedValue>
                ),
              },
              { label: "كرتون مستقل", value: <LockedValue>{ship.separate_carton ? "نعم" : "لا"}</LockedValue> },
              { label: "موافقة الناقل", value: <LockedValue>{ship.carrier_approval_required ? "مطلوبة قبل الشحن" : "غير مطلوبة"}</LockedValue> },
              { label: "معفى من رقم الهيكل", value: <LockedValue>{ship.vin_exempt ? "نعم" : "لا"}</LockedValue> },
            ]}
          />
          <p className="hint">هذي الأعمدة من قرار القائد (رسوم الشحن وأهلية الشحن)، والمشرف يقرؤها ولا يعدّلها.</p>
        </DetailSection>
      ) : null}
      <DetailSection title="سجل الصف">
        <VersionHistory entries={versions} options={options} />
      </DetailSection>
    </>
  );
}
