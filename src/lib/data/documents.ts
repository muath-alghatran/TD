import "server-only";
import type { GradeKey } from "@/data/grades";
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
import type { ServiceSpecialty } from "@/data/services";
import { WARRANTY_PENDING_LINE, type WarrantyRuleRow } from "@/data/warranty-rules";
import { toDocumentView, type CertificateData, type KashfiyaReading, type WheelAlignment } from "@/lib/certificate-schema";
import { readTable, readWithSeedFallback } from "@/lib/db/content";
import { publicExecutor } from "@/lib/db/exec";
import { eq } from "@/lib/db/exec/types";
import { documentPhotoPath } from "@/lib/media/document-photos";
import type { TokenDocument } from "@/lib/db/types";
import { defineReader } from "./define";
import { TAGS } from "./tags";
import { readWarrantyRules } from "./warranty.server";

export type { DocumentPhotoRow, MaintenanceDocumentRow, MaintenanceDocumentStatus, WarrantyItemRow } from "@/data/maintenance-documents";
export { EMPTY_PHOTO_SLOTS, SAMPLE_ALIGNMENT_READINGS, SAMPLE_ELECTRICAL_READINGS } from "@/data/maintenance-documents";
export { todayIso, verifyPath, warrantyStatus } from "@/lib/certificate-schema";

/** النطاق العام للموقع — يُضبط بـ NEXT_PUBLIC_SITE_URL حين يُربط نطاق حقيقي */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://td-xi-six.vercel.app").replace(/\/$/, "");

/** رمز وثيقة المثال الثابتة */
export const SAMPLE_DOCUMENT_TOKEN = "sample";

/** التاريخ بتوقيت الرياض «2026-12-05» من وقت ISO (والتاريخ وحده كما هو) */
function riyadhDay(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? iso : new Date(at.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * وثيقة الرمز العامة بشكل صف الجدول. الجوال يصل مموّهاً من القاعدة (token_document) والأرقام المخفية
 * أصفار، فلا يخرج الرقم الكامل ويبقى maskPhone في العرض يعطي «•••••••123» نفسه.
 */
export function documentFromToken(doc: TokenDocument): MaintenanceDocumentRow {
  return {
    id: doc.id,
    token: doc.token,
    number: doc.number,
    request_id: null,
    issued_at: riyadhDay(doc.issued_at),
    sample: doc.sample,
    status: doc.status,
    customer_phone: (doc.customer_phone_masked ?? "").replace(/•/g, "0"),
    vehicle: doc.vehicle as unknown as MaintenanceDocumentRow["vehicle"],
    services: doc.services,
    parts: doc.parts as unknown as MaintenanceDocumentRow["parts"],
    electrical_readings: doc.electrical_readings as unknown as MaintenanceDocumentRow["electrical_readings"],
    alignment_readings: doc.alignment_readings as unknown as MaintenanceDocumentRow["alignment_readings"],
    photos: doc.photos as unknown as MaintenanceDocumentRow["photos"],
    warranty_items: doc.warranty_items as unknown as MaintenanceDocumentRow["warranty_items"],
  };
}

function seedDocument(token: string): MaintenanceDocumentRow | null {
  const row = MAINTENANCE_DOCUMENTS.find((d) => d.token === token);
  return row ? structuredClone(row) : null;
}

/** وثائق المثال الثابتة في البذرة — وثائق الطلبات تُقرأ برمزها (getMaintenanceDocument) أو بجلسة صاحبها */
export const listMaintenanceDocuments = defineReader("listMaintenanceDocuments", TAGS.content, async (): Promise<MaintenanceDocumentRow[]> =>
  MAINTENANCE_DOCUMENTS.filter((d) => d.sample).map((d) => structuredClone(d)),
);

/**
 * صور الكشفية محفوظة «media:<id>» بحاوية خاصة: تظهر برابط مسار صور الوثيقة (يتحقق من الرمز ويوقّع الخادم رابطاً
 * قصيراً)، والصورة التي لا تتحقق منها القاعدة (ليست document_photo لهذه الوثيقة) تبقى فارغة. تُستعمل لصفحة
 * التحقق العامة ولوثيقة صاحب الطلب معاً.
 */
export async function linkDocumentPhotos(row: MaintenanceDocumentRow): Promise<MaintenanceDocumentRow> {
  if (!row.photos.some((p) => p.image_url?.startsWith("media:"))) return row;
  const shown = new Set(((await publicExecutor().rpc("token_document_photos", { p_token: row.token })) ?? []).map((p) => p.key));
  return {
    ...row,
    photos: row.photos.map((p) => ({
      ...p,
      image_url: p.image_url?.startsWith("media:") ? (shown.has(p.key) ? documentPhotoPath(row.token, p.key) : null) : p.image_url,
    })),
  };
}

/** الوثيقة برمزها من القاعدة (token_document للزائر، بلا تخزين مؤقت)، أو null */
export const getMaintenanceDocument = defineReader("getMaintenanceDocument", TAGS.content, (token: string): Promise<MaintenanceDocumentRow | null> =>
  readWithSeedFallback(
    "token_document",
    async () => {
      const doc = await publicExecutor().rpc("token_document", { p_token: token });
      if (!doc) return null;
      return linkDocumentPhotos(documentFromToken(doc));
    },
    () => seedDocument(token),
  ),
);

/**
 * صف الجدول بشكل قالب الوثيقة العام: رقم الجوال مموّه (آخر 3 أرقام)، والضمان الإجمالي من بنوده،
 * والسطر البديل لمدة الضمان من جدول الضمان. today بصيغة ISO «2026-12-05» لحساب حالة الضمان.
 */
export function documentView(row: MaintenanceDocumentRow, today: string, siteUrl: string = SITE_URL): CertificateData {
  return toDocumentView(row, today, { siteUrl, pendingLine: WARRANTY_PENDING_LINE });
}

/**
 * ما يحتاجه توليد وثيقة الطلب في اللوحة (src/lib/kashfiya-parts.ts) من جداول المحتوى، كائناً
 * قابلاً للتسلسل تقرؤه صفحة الخادم وتمرره خاصيةً — فكود المتصفح لا يستورد src/data.
 * حين تتولد الوثائق في القاعدة (_issue_maintenance_document) يُحذف هذا السياق.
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

async function buildDocumentContext(): Promise<DocumentContext> {
  const [types, services, offers, tasfiyaParts, grades, rules, vehicles, generations] = await Promise.all([
    readTable("part_types", { columns: ["key", "system", "category_key"], filters: [eq("published", true)] }),
    readTable("services", { columns: ["slug", "specialty"] }),
    readTable("tasfiya_offers", { columns: ["slug"], order: [{ column: "sort" }, { column: "slug" }] }),
    readTable("tasfiya_parts", { columns: ["name", "category_key"], order: [{ column: "sort" }, { column: "key" }] }),
    readTable("grades", { columns: ["key", "name"], order: [{ column: "sort" }, { column: "key" }] }),
    readWarrantyRules(),
    readTable("vehicles", { columns: ["slug", "brand_ar", "model_ar"] }),
    readTable("vehicle_generations", { columns: ["id", "code", "label", "year_from", "year_to"] }),
  ]);
  const partTypes: DocumentContext["partTypes"] = {};
  for (const t of types) if (t.system) partTypes[t.key] = { system: t.system as PartSystemKey, category: t.category_key as PartCategoryKey };
  const offerParts = tasfiyaParts.map((p) => ({ name: p.name, category: p.category_key as PartCategoryKey }));
  return {
    siteUrl: SITE_URL,
    pendingLine: WARRANTY_PENDING_LINE,
    serviceSpecialty: Object.fromEntries(services.map((s) => [s.slug, s.specialty])),
    partTypes,
    offerParts: Object.fromEntries(offers.map((o) => [o.slug, offerParts.map((p) => ({ ...p }))])),
    grades: grades.map((g) => ({ key: g.key as GradeKey, name: g.name })),
    warrantyRules: rules,
    vehicles: Object.fromEntries(vehicles.map((v) => [v.slug, { make: v.brand_ar, model: v.model_ar }])),
    generations: Object.fromEntries(
      generations.map((g) => [g.id, { code: g.code ?? "", label: g.year_from === null && g.year_to === null ? "" : g.label }]),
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
