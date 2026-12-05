import { MAINTENANCE_DOCUMENTS, type MaintenanceDocumentRow } from "@/data/maintenance-documents";
import { WARRANTY_PENDING_LINE } from "@/data/warranty-rules";
import { maskPhone, type CertificateData } from "@/lib/certificate-schema";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { DocumentPhotoRow, MaintenanceDocumentRow, MaintenanceDocumentStatus, WarrantyItemRow } from "@/data/maintenance-documents";
export { EMPTY_PHOTO_SLOTS, SAMPLE_ALIGNMENT_READINGS, SAMPLE_ELECTRICAL_READINGS } from "@/data/maintenance-documents";

/** النطاق العام للموقع — يُضبط بـ NEXT_PUBLIC_SITE_URL حين يُربط نطاق حقيقي */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://td-xi-six.vercel.app").replace(/\/$/, "");

/** رمز وثيقة المثال الثابتة */
export const SAMPLE_DOCUMENT_TOKEN = "sample";

/** وثائق الجدول الثابتة (وثيقة المثال الآن) — وثائق الطلبات التجريبية في src/lib/demo/documents.ts */
export const listMaintenanceDocuments = defineReader("listMaintenanceDocuments", TAGS.content, (): MaintenanceDocumentRow[] => [
  ...MAINTENANCE_DOCUMENTS,
]);

export const getMaintenanceDocument = defineReader("getMaintenanceDocument", TAGS.content, (token: string): MaintenanceDocumentRow | null =>
  MAINTENANCE_DOCUMENTS.find((d) => d.token === token) ?? null,
);

export function verifyPath(token: string): string {
  return `/verify/${encodeURIComponent(token)}`;
}

/** حالة ضمان الوثيقة اليوم: ساري ما لم تنتهِ كل بنوده المحددة المدة، أو تُلغَ الوثيقة */
export function warrantyStatus(row: Pick<MaintenanceDocumentRow, "status" | "warranty_items">, today: string): string | null {
  if (row.warranty_items.length === 0) return null;
  if (row.status !== "valid") return "موقوف";
  const dated = row.warranty_items.filter((w) => w.ends_at !== null);
  if (dated.length === row.warranty_items.length && dated.every((w) => (w.ends_at as string) < today)) return "منتهي";
  return "ساري";
}

/**
 * صف الجدول بشكل قالب الوثيقة العام: رقم الجوال مموّه (آخر 3 أرقام)، والضمان الإجمالي من بنوده.
 * today بصيغة ISO «2026-12-05» لحساب حالة الضمان.
 */
export function documentView(row: MaintenanceDocumentRow, today: string, siteUrl: string = SITE_URL): CertificateData {
  const status = warrantyStatus(row, today);
  const allSet = row.warranty_items.length > 0 && row.warranty_items.every((w) => w.months !== null);
  return {
    number: row.number,
    issuedAt: row.issued_at,
    sample: row.sample,
    vehicle: {
      make: row.vehicle.make,
      model: row.vehicle.model,
      year: row.vehicle.year,
      generationCode: row.vehicle.generation_code,
      generationLabel: row.vehicle.generation_label,
      vin: row.vehicle.vin,
      vinIsExample: row.vehicle.vin_is_example,
    },
    services: [...row.services],
    parts: row.parts.map((p) => ({ ...p })),
    readings: row.electrical_readings.map((r) => ({ ...r })),
    alignment: row.alignment_readings.map((w) => ({ ...w })),
    photos: row.photos.map((p) => ({ key: p.key, label: p.label, imageUrl: p.image_url })),
    warranty:
      status === null
        ? null
        : { covers: "القطع والتركيب", term: allSet ? "لكل بند مدته في الجدول" : "حسب القطعة وجودتها", status },
    warrantyItems: row.warranty_items.map((w) => ({ item: w.item, months: w.months, startsAt: w.starts_at, endsAt: w.ends_at })),
    phoneMasked: row.customer_phone ? maskPhone(row.customer_phone) : null,
    verifyUrl: `${siteUrl}${verifyPath(row.token)}`,
  };
}

/** سطر مدة بند الضمان: «12 شهراً»، أو السطر البديل ما دامت غير محددة */
export { WARRANTY_PENDING_LINE };
