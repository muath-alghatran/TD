/**
 * وثائق الصيانة في العرض التجريبي — وثيقة واحدة لكل طلب مسلَّم، تتولد عند وصول الطلب «تم التسليم»
 * ببيانات مثال وعليها «نموذج» (برومت v2.0، القسم 8). الصف بنفس شكل جدول maintenance_documents
 * (src/data/maintenance-documents.ts)، فحين تُربط القاعدة يتغير المصدر والصفحات كما هي.
 *
 * ما يحتاجه التوليد من جداول src/data يصل في DocumentContext تقرؤه صفحة الخادم
 * (getDocumentContext) وتمرره خاصيةً — هذا الملف لا يستورد src/data.
 */
import type { MaintenanceDocumentRow, WarrantyItemRow } from "@/data/maintenance-documents";
import { todayIso, warrantyEnd, type InstalledPart } from "@/lib/certificate-schema";
import type { DocumentContext } from "@/lib/data/documents";
import { getGaragedVehicles, type GaragedVehicle } from "@/lib/garage";
import { OTHER_SERVICE_TITLE, isOtherService, requestProblem, requestServices } from "@/lib/request-services";
import { isCompleteVin } from "@/lib/vin";
import { DEMO_KEYS, readJson, writeJson } from "./storage";
import type { RequestRow } from "./types";

/** عنوان خانة الجودة في تفاصيل طلب القطعة وعرض التصفية */
const GRADE_DETAIL_LABEL = "الجودة";

/** جزآ الكشفية في الوثيقة: قراءات الكهرباء، وزوايا الميزان — وقد يجتمعان في طلب واحد */
export interface KashfiyaParts {
  electrical: boolean;
  alignment: boolean;
}

/** رمز عام عشوائي لا يُخمَّن — لرابط التحقق ورمز QR */
export function newDocumentToken(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID().replace(/-/g, "");
  // متصفح قديم بلا randomUUID: 16 بايتاً عشوائياً من المولّد الآمن نفسه
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** «TD-K-24817» من رمز الطلب «TD-24817» */
export function documentNumber(requestCode: string): string {
  return `TD-K-${requestCode.replace(/\D/g, "")}`;
}

/**
 * أي جزء من الكشفية يخص شغل الطلب. الحجز بكل خدماته: جزء الكهرباء إذا فيه خدمة كهرباء، وجزء
 * الميزان إذا فيه خدمة ميزان، وكلاهما إذا اجتمعتا، و«أخرى» وحدها بلا كشفية.
 */
export function kashfiyaParts(request: Pick<RequestRow, "kind" | "service_key"> & Partial<Pick<RequestRow, "services">>, context: DocumentContext): KashfiyaParts {
  switch (request.kind) {
    case "booking": {
      const specialties = requestServices(request).map((s) => (s.service_slug ? context.serviceSpecialty[s.service_slug] : undefined));
      return { electrical: specialties.includes("electrical"), alignment: specialties.includes("alignment") };
    }
    case "part": {
      const system = context.partTypes[request.service_key]?.system;
      return { electrical: system === "electrical" || system === "ac", alignment: system === "chassis" };
    }
    // المفاتيح وتصفية الكهرباء ضمن تخصص الكهرباء
    case "keys":
    case "tasfiya":
      return { electrical: true, alignment: false };
    default:
      return { electrical: false, alignment: false };
  }
}

interface PartLine extends InstalledPart {
  /** فئة الضمان ومفتاح الجودة — لقراءة المدة من جدول الضمان */
  category: string | null;
  gradeKey: string | null;
}

function installedParts(request: RequestRow, context: DocumentContext): PartLine[] {
  const gradeName = request.details.find((d) => d.label === GRADE_DETAIL_LABEL)?.value ?? null;
  const grade = context.grades.find((g) => g.name === gradeName) ?? null;
  switch (request.kind) {
    case "part":
      return [
        {
          name: request.service_label,
          grade: grade?.name ?? null,
          qty: 1,
          category: context.partTypes[request.service_key]?.category ?? null,
          gradeKey: grade?.key ?? null,
        },
      ];
    case "keys":
      return [{ name: request.service_label, grade: null, qty: 1, category: "electrical", gradeKey: null }];
    case "tasfiya":
      return (context.offerParts[request.service_key] ?? []).map((p) => ({
        name: p.name,
        grade: grade?.name ?? null,
        qty: 1,
        category: p.category,
        gradeKey: grade?.key ?? null,
      }));
    default:
      return [];
  }
}

function servicesOf(request: RequestRow): string[] {
  if (request.kind === "part") return [`تركيب ${request.service_label}`];
  if (request.kind === "keys") return [`${request.service_label} مع البرمجة في المركز`];
  if (request.kind !== "booking") return [request.service_label];
  // الحجز: كل خدمات الطلب بترتيب اختيارها، و«أخرى» بالمشكلة كما كتبها العميل
  const problem = requestProblem(request);
  return requestServices(request).map((s) => (isOtherService(s) ? (problem ? `${OTHER_SERVICE_TITLE}: ${problem}` : OTHER_SERVICE_TITLE) : s.label));
}

const YEAR_TAIL = /(?:^|\s)((?:19|20)\d{2})$/;

function vehicleOf(request: RequestRow, context: DocumentContext, garage: readonly GaragedVehicle[]): MaintenanceDocumentRow["vehicle"] {
  const generation = request.vehicle_generation_id ? context.generations[request.vehicle_generation_id] : undefined;
  const garaged = request.vehicle_id ? garage.find((v) => v.id === request.vehicle_id) : undefined;
  if (garaged) {
    const savedGeneration = garaged.generationId ? context.generations[garaged.generationId] : undefined;
    return {
      make: garaged.make,
      model: garaged.model,
      year: garaged.year > 0 ? garaged.year : null,
      generation_code: garaged.generationCode || savedGeneration?.code || generation?.code || "",
      generation_label: garaged.generationLabel || savedGeneration?.label || generation?.label || null,
      vin: isCompleteVin(garaged.vin) ? garaged.vin : "",
      vin_is_example: false,
      label: null,
    };
  }
  const listed = request.vehicle_slug ? context.vehicles[request.vehicle_slug] : undefined;
  if (listed) {
    const year = YEAR_TAIL.exec(request.vehicle_label.trim())?.[1];
    return {
      make: listed.make,
      model: listed.model,
      year: year ? Number(year) : null,
      generation_code: generation?.code ?? "",
      generation_label: generation?.label || null,
      vin: "",
      vin_is_example: false,
      label: null,
    };
  }
  // «سيارتك مو في القائمة؟»: تُكتب كما كتبها العميل، بلا تخمين للماركة والموديل
  return { make: "", model: "", year: null, generation_code: "", generation_label: null, vin: "", vin_is_example: false, label: request.vehicle_label };
}

export interface BuildDocumentExtras {
  /** سيارات كراجي — منها بيانات السيارة حين يحمل الطلب vehicle_id */
  garage?: readonly GaragedVehicle[];
  /** للاختبار: رمز ثابت بدل العشوائي */
  token?: string;
}

/**
 * يبني صف وثيقة الصيانة لطلب مسلَّم، أو null لطلب السطحة (نقل لا صيانة). دالة صرفة: القراءات
 * والزوايا «قيم مثال»، وخانتا الصور فارغتان، ومدد الضمان من جدول الضمان فقط (null = لم تُحدَّد).
 */
export function buildDocumentRow(
  request: RequestRow,
  context: DocumentContext,
  now: Date = new Date(),
  extras: BuildDocumentExtras = {},
): MaintenanceDocumentRow | null {
  if (request.kind === "tow") return null;
  const issued = todayIso(request.delivered_at ? new Date(request.delivered_at) : now);
  const parts = installedParts(request, context);
  const kashfiya = kashfiyaParts(request, context);
  const warranty: WarrantyItemRow[] = parts.map((p) => {
    const months = context.warrantyRules.find((r) => r.category_key === p.category && r.grade_key === p.gradeKey)?.months ?? null;
    return { item: p.grade ? `${p.name} (${p.grade})` : p.name, months, starts_at: issued, ends_at: warrantyEnd(issued, months) };
  });
  return {
    id: `doc-${request.id}`,
    token: extras.token ?? newDocumentToken(),
    number: documentNumber(request.code),
    request_id: request.id,
    issued_at: issued,
    sample: true,
    status: "valid",
    customer_phone: request.customer_phone,
    vehicle: vehicleOf(request, context, extras.garage ?? []),
    services: servicesOf(request),
    parts: parts.map(({ name, grade, qty }) => ({ name, grade, qty })),
    electrical_readings: kashfiya.electrical ? context.sampleElectricalReadings.map((r) => ({ ...r })) : [],
    alignment_readings: kashfiya.alignment ? context.sampleAlignmentReadings.map((w) => ({ ...w })) : [],
    photos: context.emptyPhotoSlots.map((p) => ({ ...p })),
    warranty_items: warranty,
  };
}

/**
 * هل للطلب وثيقة صيانة؟ (القرار 12) المسلَّم لما عُمل في المركز فقط: حجز ومفاتيح وتصفية وقطعة مركبة عندنا.
 * السطحة وطلب القطعة المشحونة أو المستلمة يُسلَّمان بلا وثيقة (الأخير بفاتورة فيها الضمان). وثائق الطلبات
 * الحقيقية تصدرها القاعدة (src/lib/db/orders/mine)، وهذه الدالة للعرض التجريبي القديم فقط.
 */
export function hasDocument(request: Pick<RequestRow, "kind" | "stage"> & { fulfillment?: "fit" | "pickup" | "ship" | "local" | null }): boolean {
  if (request.stage !== "delivered" || request.kind === "tow") return false;
  return request.kind !== "part" || request.fulfillment === "fit";
}

export function documentPath(requestId: string): string {
  return `/orders/${encodeURIComponent(requestId)}/document`;
}

/* — المخزن — */

export function parseDocuments(value: unknown): MaintenanceDocumentRow[] {
  return Array.isArray(value) ? (value as MaintenanceDocumentRow[]).filter((d) => d && typeof d.token === "string" && typeof d.number === "string") : [];
}

export function readDocuments(): MaintenanceDocumentRow[] {
  return parseDocuments(readJson<unknown>(DEMO_KEYS.documents, []));
}

/** الأحدث أولاً */
export function sortDocumentsNewestFirst(rows: readonly MaintenanceDocumentRow[]): MaintenanceDocumentRow[] {
  return [...rows].sort((a, b) => b.issued_at.localeCompare(a.issued_at) || b.number.localeCompare(a.number));
}

export function findDocumentByRequest(rows: readonly MaintenanceDocumentRow[], requestId: string): MaintenanceDocumentRow | null {
  return rows.find((d) => d.request_id === requestId) ?? null;
}

export function findDocumentByToken(rows: readonly MaintenanceDocumentRow[], token: string): MaintenanceDocumentRow | null {
  return rows.find((d) => d.token === token) ?? null;
}

/**
 * وثيقة الطلب المسلَّم: المخزّنة إن وُجدت، وإلا تتولد وتُخزَّن — فتكرار النداء لا يغيّر شيئاً.
 * تُنادى حين ينقل المشرف الطلب إلى «تم التسليم»، واحتياطاً حين يفتح العميل وثيقته أو كراجي
 * (لطلبات المثال وما سُلّم قبل هذه النسخة). null لطلب غير مسلَّم أو طلب سطحة.
 */
export function ensureDocument(request: RequestRow, context: DocumentContext, now: Date = new Date()): MaintenanceDocumentRow | null {
  if (!hasDocument(request)) return null;
  const rows = readDocuments();
  const stored = findDocumentByRequest(rows, request.id);
  if (stored) return stored;
  const row = buildDocumentRow(request, context, now, { garage: getGaragedVehicles() });
  if (!row) return null;
  writeJson(DEMO_KEYS.documents, [...rows, row]);
  return row;
}
