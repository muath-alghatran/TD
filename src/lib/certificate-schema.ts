/**
 * شكل وثيقة صيانة السيارة — وثيقة واحدة لكل طلب مسلَّم، فيها الكشفية (قراءات الكهرباء قبل وبعد،
 * وزوايا الميزان لكل عجلة قبل وبعد مع المدى المسموح)، والخدمات المنفذة، والقطع المركبة بجودتها،
 * وخانتا صور قبل وبعد، والضمان لكل بند، ورمز QR للمصادقة (برومت v2.0، القسم 8).
 *
 * مدخل القالب الوحيد CertificateDocument: النموذج يمرر وثيقة المثال من src/data، ووثيقة الطلب
 * تتولد في العرض التجريبي عند «تم التسليم» (src/lib/demo/documents.ts)، ولاحقاً من القاعدة.
 * الوثيقة للعرض العام: رقم الجوال فيها مموّه دائماً، والرقم الكامل يبقى في صف الجدول.
 */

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
    make: string;
    model: string;
    year: number;
    generationCode: string;
    /** مدى الجيل كما في منتقي السيارة — «2012-2017» */
    generationLabel: string | null;
    /** كاملاً في الوثيقة الحقيقية — ومموّهاً في النموذج. فارغ = لا رقم هيكل */
    vin: string;
    vinIsExample: boolean;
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
    status: string;
  } | null;
  /** الضمان لكل بند */
  warrantyItems: WarrantyItem[];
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
