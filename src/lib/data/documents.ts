import type { GradeKey } from "@/data/grades";
import { GRADES } from "@/data/grades";
import {
  EMPTY_PHOTO_SLOTS,
  MAINTENANCE_DOCUMENTS,
  SAMPLE_ALIGNMENT_READINGS,
  SAMPLE_ELECTRICAL_READINGS,
  type DocumentPhotoRow,
  type MaintenanceDocumentRow,
} from "@/data/maintenance-documents";
import type { PartCategoryKey } from "@/data/part-categories";
import type { PartSystemKey } from "@/data/part-systems";
import { PART_TYPES } from "@/data/part-types";
import { SERVICES, type ServiceSpecialty } from "@/data/services";
import { TASFIYA_OFFERS, TASFIYA_PARTS } from "@/data/tasfiya-offers";
import { VEHICLE_GENERATIONS } from "@/data/vehicle-generations";
import { VEHICLES } from "@/data/vehicles";
import { WARRANTY_PENDING_LINE, WARRANTY_RULES, type WarrantyRuleRow } from "@/data/warranty-rules";
import { toDocumentView, type CertificateData, type KashfiyaReading, type WheelAlignment } from "@/lib/certificate-schema";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { DocumentPhotoRow, MaintenanceDocumentRow, MaintenanceDocumentStatus, WarrantyItemRow } from "@/data/maintenance-documents";
export { EMPTY_PHOTO_SLOTS, SAMPLE_ALIGNMENT_READINGS, SAMPLE_ELECTRICAL_READINGS } from "@/data/maintenance-documents";
export { todayIso, verifyPath, warrantyStatus } from "@/lib/certificate-schema";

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

/**
 * صف الجدول بشكل قالب الوثيقة العام: رقم الجوال مموّه (آخر 3 أرقام)، والضمان الإجمالي من بنوده،
 * والسطر البديل لمدة الضمان من جدول الضمان. today بصيغة ISO «2026-12-05» لحساب حالة الضمان.
 */
export function documentView(row: MaintenanceDocumentRow, today: string, siteUrl: string = SITE_URL): CertificateData {
  return toDocumentView(row, today, { siteUrl, pendingLine: WARRANTY_PENDING_LINE });
}

/**
 * ما يحتاجه توليد وثيقة الطلب في العرض التجريبي (src/lib/demo/documents.ts) من جداول src/data،
 * كائناً قابلاً للتسلسل تقرؤه صفحة الخادم وتمرره خاصيةً — فكود المتصفح لا يستورد src/data.
 * حين تُربط القاعدة تتولد الوثيقة في الخادم من الجداول نفسها ويُحذف هذا السياق.
 */
export interface DocumentContext {
  siteUrl: string;
  /** WARRANTY_PENDING_LINE — يُعرض مكان مدة بند لم تُحدَّد */
  pendingLine: string;
  /** slug الخدمة ← تخصصها (الميزان أو الكهرباء) */
  serviceSpecialty: Record<string, ServiceSpecialty>;
  /** مفتاح نوع القطعة ← نظامها وفئة ضمانها (المنشور فقط) */
  partTypes: Record<string, { system: PartSystemKey; category: PartCategoryKey }>;
  /** slug عرض التصفية ← قطعه الجديدة */
  offerParts: Record<string, { name: string; category: PartCategoryKey }[]>;
  grades: { key: GradeKey; name: string }[];
  warrantyRules: WarrantyRuleRow[];
  /** slug الموديل ← الماركة والموديل */
  vehicles: Record<string, { make: string; model: string }>;
  /** معرّف الجيل ← رمزه ومداه («» للجيل الوحيد الذي يغطي كل السنوات) */
  generations: Record<string, { code: string; label: string }>;
  /** بيانات المثال التي تُملأ بها وثيقة العرض التجريبي */
  sampleElectricalReadings: KashfiyaReading[];
  sampleAlignmentReadings: WheelAlignment[];
  emptyPhotoSlots: DocumentPhotoRow[];
}

function buildDocumentContext(): DocumentContext {
  const partTypes: DocumentContext["partTypes"] = {};
  for (const t of PART_TYPES) if (t.published && t.system) partTypes[t.key] = { system: t.system, category: t.category_key };
  const offerParts = TASFIYA_PARTS.map((p) => ({ name: p.name, category: p.category_key }));
  return {
    siteUrl: SITE_URL,
    pendingLine: WARRANTY_PENDING_LINE,
    serviceSpecialty: Object.fromEntries(SERVICES.map((s) => [s.slug, s.specialty])),
    partTypes,
    offerParts: Object.fromEntries(TASFIYA_OFFERS.map((o) => [o.slug, offerParts])),
    grades: GRADES.map((g) => ({ key: g.key, name: g.name })),
    warrantyRules: [...WARRANTY_RULES],
    vehicles: Object.fromEntries(VEHICLES.map((v) => [v.slug, { make: v.brand_ar, model: v.model_ar }])),
    generations: Object.fromEntries(
      VEHICLE_GENERATIONS.map((g) => [g.id, { code: g.code ?? "", label: g.year_from === null && g.year_to === null ? "" : g.label }]),
    ),
    sampleElectricalReadings: SAMPLE_ELECTRICAL_READINGS.map((r) => ({ ...r })),
    sampleAlignmentReadings: SAMPLE_ALIGNMENT_READINGS.map((w) => ({ ...w })),
    emptyPhotoSlots: EMPTY_PHOTO_SLOTS.map((p) => ({ ...p })),
  };
}

export const getDocumentContext = defineReader(
  "getDocumentContext",
  [TAGS.content, TAGS.services, TAGS.offers, TAGS.vehicles],
  buildDocumentContext,
);

/** سطر مدة بند الضمان ما دامت غير محددة */
export { WARRANTY_PENDING_LINE };
