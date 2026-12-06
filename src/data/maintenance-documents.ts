/**
 * جدول maintenance_documents — وثيقة صيانة لكل طلب مسلَّم (برومت v2.0، القسمان 4 و8). الصف يوسّع
 * شكل الكشفية الحالي (src/lib/certificate-schema.ts) بأعمدة الجدول: الرمز العام للتحقق، والطلب،
 * والحالة، ورقم جوال العميل كاملاً (لا يخرج من الجدول إلا مموّهاً).
 *
 * الآن صف واحد: وثيقة المثال التي تعرضها /certificate/sample و/verify/sample. وثائق الطلبات
 * تتولد في العرض التجريبي عند «تم التسليم» ببيانات مثال (src/lib/demo/documents.ts).
 * لا مدد ضمان مخترعة: months فارغة حتى يحددها المالك في جدول الضمان.
 */
import type { InstalledPart, KashfiyaReading, WheelAlignment } from "@/lib/certificate-schema";

export type MaintenanceDocumentStatus = "valid" | "superseded" | "revoked";

export interface DocumentPhotoRow {
  key: "before" | "after";
  label: string;
  image_url: string | null;
}

export interface WarrantyItemRow {
  item: string;
  /** من جدول الضمان — null = لم تُحدَّد بعد */
  months: number | null;
  /** ISO */
  starts_at: string;
  ends_at: string | null;
}

export interface MaintenanceDocumentRow {
  id: string;
  /** الرمز العام في رابط التحقق ورمز QR */
  token: string;
  /** «TD-K-24817» */
  number: string;
  /** الطلب الذي صدرت له، أو null لوثيقة المثال */
  request_id: string | null;
  /** ISO */
  issued_at: string;
  /** وثيقة مثال: عليها «نموذج» وكل قيمها «قيم مثال» */
  sample: boolean;
  status: MaintenanceDocumentStatus;
  /** 05xxxxxxxx — كاملاً في حساب العميل ولوحة التحكم فقط */
  customer_phone: string;
  vehicle: {
    /** فارغة لسيارة كتبها العميل كتابة حرة — فيُعرض label */
    make: string;
    model: string;
    /** null حين اختار العميل الجيل بمداه ولم تُسأل السنة */
    year: number | null;
    generation_code: string;
    generation_label: string | null;
    /** فارغ = لا رقم هيكل مسجّل */
    vin: string;
    vin_is_example: boolean;
    /** السيارة كما كتبها العميل، أو null لسيارة من القائمة أو كراجي */
    label: string | null;
  };
  services: string[];
  parts: InstalledPart[];
  electrical_readings: KashfiyaReading[];
  alignment_readings: WheelAlignment[];
  photos: DocumentPhotoRow[];
  warranty_items: WarrantyItemRow[];
}

/** خانتا الصور الفارغتان باسميهما */
export const EMPTY_PHOTO_SLOTS: readonly DocumentPhotoRow[] = [
  { key: "before", label: "قبل", image_url: null },
  { key: "after", label: "بعد", image_url: null },
];

/** قراءات كهرباء المثال — «قيم مثال» */
export const SAMPLE_ELECTRICAL_READINGS: readonly KashfiyaReading[] = [
  { label: "صحة البطارية", before: "71%", after: "71%" },
  { label: "جهد الشحن والمكينة شغالة", before: "12.6 V", after: "14.2 V" },
  { label: "فحص السلف (جهد التشغيل)", before: "10.1 V", after: "10.4 V" },
  { label: "الحساسات", before: "حساس الهواء خارج المدى", after: "كلها ضمن المدى" },
  { label: "الأعطال المقروءة", before: "P0562، P0101", after: "لا يوجد" },
  { label: "الأعطال الممسوحة", before: "—", after: "2" },
];

/** زوايا ميزان المثال بالدرجات — «قيم مثال»، وفيها قراءات «قبل» خارج المدى لتظهر علامتها */
export const SAMPLE_ALIGNMENT_READINGS: readonly WheelAlignment[] = [
  {
    wheel: "front-left",
    camber: { before: -1.4, after: -0.3, min: -0.8, max: 0.2 },
    caster: { before: 3.1, after: 3.4, min: 2.5, max: 4.0 },
    toe: { before: 0.32, after: 0.1, min: 0.0, max: 0.2 },
  },
  {
    wheel: "front-right",
    camber: { before: -0.2, after: -0.2, min: -0.8, max: 0.2 },
    caster: { before: 3.5, after: 3.5, min: 2.5, max: 4.0 },
    toe: { before: -0.15, after: 0.1, min: 0.0, max: 0.2 },
  },
  {
    wheel: "rear-left",
    camber: { before: -1.1, after: -1.1, min: -1.5, max: -0.5 },
    caster: null,
    toe: { before: 0.12, after: 0.12, min: 0.05, max: 0.25 },
  },
  {
    wheel: "rear-right",
    camber: { before: -1.2, after: -1.2, min: -1.5, max: -0.5 },
    caster: null,
    toe: { before: 0.31, after: 0.15, min: 0.05, max: 0.25 },
  },
];

export const MAINTENANCE_DOCUMENTS: readonly MaintenanceDocumentRow[] = [
  {
    id: "doc-sample",
    token: "sample",
    number: "TD-K-SAMPLE",
    request_id: null,
    issued_at: "2026-12-05",
    sample: true,
    status: "valid",
    customer_phone: "0500000123",
    vehicle: {
      make: "هوندا",
      model: "أكورد",
      year: 2015,
      generation_code: "CR",
      generation_label: "2012-2017",
      vin: "1HGCR2F3•••••••••",
      vin_is_example: true,
      label: null,
    },
    services: ["فحص كهرباء وكمبيوتر", "ميزان أذرعة بالكمبيوتر", "تبديل عضلات السيارة"],
    parts: [
      { name: "دينمو", grade: "وكالة", qty: 1 },
      { name: "مقص أمامي", grade: "درجة أولى", qty: 2 },
      { name: "طقم مفاتيح بصمة", grade: null, qty: 1 },
    ],
    electrical_readings: [...SAMPLE_ELECTRICAL_READINGS],
    alignment_readings: [...SAMPLE_ALIGNMENT_READINGS],
    photos: [...EMPTY_PHOTO_SLOTS],
    warranty_items: [
      { item: "دينمو (وكالة)", months: null, starts_at: "2026-12-05", ends_at: null },
      { item: "مقص أمامي (درجة أولى)", months: null, starts_at: "2026-12-05", ends_at: null },
      { item: "طقم مفاتيح بصمة", months: null, starts_at: "2026-12-05", ends_at: null },
    ],
  },
];
