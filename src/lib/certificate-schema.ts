/**
 * شكل وثيقة صيانة السيارة — وثيقة واحدة لكل طلب مسلَّم، فيها الكشفية (قراءات الكهرباء قبل وبعد،
 * وزوايا الميزان لكل عجلة قبل وبعد مع المدى المسموح)، والخدمات المنفذة، والقطع المركبة بجودتها،
 * وخانتا صور قبل وبعد، والضمان لكل بند، ورمز QR للمصادقة (برومت v2.0، القسم 8).
 *
 * مدخل القالب الوحيد CertificateDocument: النموذج يمرر وثيقة المثال من src/data، ووثيقة الطلب
 * تتولد في العرض التجريبي عند «تم التسليم» (src/lib/demo/documents.ts)، ولاحقاً من القاعدة.
 * الوثيقة للعرض العام: رقم الجوال فيها مموّه دائماً، والرقم الكامل يبقى في صف الجدول.
 */

import type { MaintenanceDocumentRow } from "@/data/maintenance-documents";

export interface InstalledPart {
  name: string;
  /** «وكالة» أو «درجة أولى»، أو null لما لا جودة له (طقم المفاتيح) */
  grade: string | null;
  qty: number;
}

/** قراءة من فحص الكهرباء قبل الشغل وبعده — القيمة كما تُكتب */
export interface KashfiyaReading {
  label: string;
  before: string;
  after: string;
}

export type WheelPosition = "front-left" | "front-right" | "rear-left" | "rear-right";

export const WHEEL_NAMES: Readonly<Record<WheelPosition, string>> = {
  "front-left": "الأمامية اليسار",
  "front-right": "الأمامية اليمين",
  "rear-left": "الخلفية اليسار",
  "rear-right": "الخلفية اليمين",
};

export type AlignmentAngleKey = "camber" | "caster" | "toe";

export const ALIGNMENT_ANGLE_NAMES: Readonly<Record<AlignmentAngleKey, string>> = {
  camber: "كامبر",
  caster: "كاستر",
  toe: "تو",
};

/** زاوية واحدة بالدرجات: القراءة قبل وبعد، والمدى المسموح */
export interface AlignmentAngle {
  before: number;
  after: number;
  min: number;
  max: number;
}

/** زوايا عجلة واحدة — الكاستر للأمامية فقط، فيكون null للخلفية */
export interface WheelAlignment {
  wheel: WheelPosition;
  camber: AlignmentAngle;
  caster: AlignmentAngle | null;
  toe: AlignmentAngle;
}

/** خانة صورة قبل أو بعد — فارغة باسمها حتى تُرفع الصورة من لوحة التحكم */
export interface DocumentPhoto {
  key: "before" | "after";
  label: string;
  imageUrl: string | null;
}

/** ضمان بند واحد: مدته وبدايته ونهايته. المدة من جدول الضمان، وnull = لم تُحدَّد بعد */
export interface WarrantyItem {
  item: string;
  months: number | null;
  /** ISO */
  startsAt: string;
  /** ISO، أو null ما دامت المدة غير محددة */
  endsAt: string | null;
}

export interface CertificateData {
  number: string;
  /** ISO */
  issuedAt: string;
  /** نموذج توضيحي: لافتة وعلامة مائية، وكل القيم «قيم مثال» */
  sample: boolean;
  vehicle: {
    /** فارغة حين كتب العميل سيارته كتابة حرة — فيُعرض label مكان الماركة والموديل */
    make: string;
    model: string;
    /** null حين اختار العميل الجيل بمداه ولم تُسأل السنة */
    year: number | null;
    generationCode: string;
    /** مدى الجيل كما في منتقي السيارة — «2012-2017» */
    generationLabel: string | null;
    /** كاملاً في الوثيقة الحقيقية — ومموّهاً في النموذج. فارغ = لا رقم هيكل مسجّل */
    vin: string;
    vinIsExample: boolean;
    /** السيارة كما كتبها العميل («سيارتك مو في القائمة؟») — null لسيارة من القائمة أو كراجي */
    label: string | null;
  };
  /** الخدمات المنفذة */
  services: string[];
  /** جدول القطع المركبة */
  parts: InstalledPart[];
  /** كشفية الكهرباء: القراءات قبل وبعد — فارغة إن لم يكن في الطلب كهرباء */
  readings: KashfiyaReading[];
  /** كشفية الميزان: زوايا كل عجلة — فارغة إن لم يكن في الطلب ميزان */
  alignment: WheelAlignment[];
  /** خانتا صور قبل وبعد */
  photos: DocumentPhoto[];
  /** null حين لا ضمان — يُخفى القسم ولا تُخترع مدة */
  warranty: {
    covers: string;
    term: string;
    /** «ساري» أو «منتهي» أو «موقوف»، وnull ما دامت المدد لم تُحدَّد — يُعرض مكانها warrantyPendingLine */
    status: string | null;
  } | null;
  /** الضمان لكل بند */
  warrantyItems: WarrantyItem[];
  /** السطر البديل لمدة بند لم تُحدَّد في جدول الضمان — من src/data/warranty-rules عبر طبقة القراءة */
  warrantyPendingLine: string;
  /** رقم الجوال المسجّل عليه الضمان، مموّهاً: آخر 3 أرقام فقط */
  phoneMasked: string | null;
  /** رابط صفحة التحقق في رمز QR */
  verifyUrl: string;
}

/** هل القراءة داخل المدى المسموح؟ */
export function angleInRange(value: number, angle: Pick<AlignmentAngle, "min" | "max">): boolean {
  return value >= angle.min && value <= angle.max;
}

/** «‎-1.40°» — بخانتين عشريتين وأرقام لاتينية */
export function formatAngle(value: number): string {
  return `${value.toFixed(2)}°`;
}

/** رقم الجوال مموّهاً: آخر 3 أرقام فقط — «•••••••567» */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "•".repeat(digits.length);
  return `${"•".repeat(digits.length - 3)}${digits.slice(-3)}`;
}

/** مسار صفحة التحقق العامة لرمز وثيقة */
export function verifyPath(token: string): string {
  return `/verify/${encodeURIComponent(token)}`;
}

/** «2026-12-06» بتوقيت الرياض — لحساب حالة الضمان اليوم */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** نهاية ضمان بند: بدايته + مدته بالأشهر، أو null ما دامت المدة غير محددة (لا تُخترع مدة) */
export function warrantyEnd(startsAt: string, months: number | null): string | null {
  if (months === null) return null;
  const [y, m, d] = startsAt.slice(0, 10).split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1 + months, d));
  // 31 يناير + شهر = آخر فبراير، لا 3 مارس
  if (end.getUTCDate() !== d) end.setUTCDate(0);
  return end.toISOString().slice(0, 10);
}

/**
 * حالة ضمان الوثيقة اليوم (برومت v2.1 §7): «موقوف» للوثيقة الملغاة أو المستبدلة، و«ساري» حين يوجد
 * بند محدد المدة لم ينتهِ، و«منتهي» حين تكون كل البنود محددة المدة وانتهت. وnull في حالتين: لا بنود
 * ضمان أصلاً، أو لا بند سارٍ وبعض البنود بلا مدة بعد — فلا تُكتب حالة توحي بمدة لم تُحدَّد، ويُعرض
 * مكانها سطر جدول الضمان البديل (warrantyPendingLine).
 */
export function warrantyStatus(row: Pick<MaintenanceDocumentRow, "status" | "warranty_items">, today: string): string | null {
  if (row.warranty_items.length === 0) return null;
  if (row.status !== "valid") return "موقوف";
  const dated = row.warranty_items.filter((w) => w.ends_at !== null);
  if (dated.some((w) => (w.ends_at as string) >= today)) return "ساري";
  return dated.length === row.warranty_items.length ? "منتهي" : null;
}

/**
 * حالة بند واحد اليوم: «ساري» أو «منتهي»، و«موقوف» إن أُلغيت الوثيقة أو استُبدلت. البند الذي لم
 * تُحدَّد مدته بلا حالة (null): سطره يعرض السطر البديل للمدة، ولا يُكتب بجانبه «ساري».
 */
export function warrantyItemStatus(item: Pick<WarrantyItem, "endsAt">, today: string, overall: string | null): string | null {
  if (overall === "موقوف") return "موقوف";
  if (item.endsAt === null) return null;
  return item.endsAt < today ? "منتهي" : "ساري";
}

export interface DocumentViewOptions {
  /** النطاق العام للموقع بلا شرطة أخيرة — لرابط التحقق في رمز QR */
  siteUrl: string;
  /** WARRANTY_PENDING_LINE من جدول الضمان */
  pendingLine: string;
}

/**
 * صف الجدول بشكل قالب الوثيقة العام: رقم الجوال مموّه (آخر 3 أرقام)، والضمان الإجمالي من بنوده.
 * today بصيغة ISO «2026-12-05» لحساب حالة الضمان. دالة صرفة: يستعملها الخادم لصفوف الجدول،
 * والمتصفح لوثائق العرض التجريبي.
 */
export function toDocumentView(row: MaintenanceDocumentRow, today: string, options: DocumentViewOptions): CertificateData {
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
      label: row.vehicle.label ?? null,
    },
    services: [...row.services],
    parts: row.parts.map((p) => ({ ...p })),
    readings: row.electrical_readings.map((r) => ({ ...r })),
    alignment: row.alignment_readings.map((w) => ({ ...w })),
    photos: row.photos.map((p) => ({ key: p.key, label: p.label, imageUrl: p.image_url })),
    warranty:
      row.warranty_items.length === 0
        ? null
        : { covers: "القطع والتركيب", term: allSet ? "لكل بند مدته في الجدول" : "حسب القطعة وجودتها", status },
    warrantyItems: row.warranty_items.map((w) => ({ item: w.item, months: w.months, startsAt: w.starts_at, endsAt: w.ends_at })),
    warrantyPendingLine: options.pendingLine,
    phoneMasked: row.customer_phone ? maskPhone(row.customer_phone) : null,
    verifyUrl: `${options.siteUrl}${verifyPath(row.token)}`,
  };
}
