/**
 * جدول services — خدمات الحجز في /booking (والرابط ‎?service=<slug>‎ يختار الخدمة مسبقاً).
 * التخصصان متساويان: الميزان (ومعه عضلات السيارة) والكهرباء (ومعها المكيف والمفاتيح).
 * بلا أسعار: تحت كل خدمة «السعر بعد التأكيد»، والمبلغ يثبّته المشرف عند الاعتماد ويصل
 * العميل في رسالة التأكيد.
 */

export type ServiceSpecialty = "alignment" | "electrical";

export type ServiceIcon =
  | "zap"
  | "battery"
  | "cog"
  | "gauge"
  | "sparkles"
  | "key"
  | "snowflake"
  | "crosshair"
  | "scanSearch"
  | "wrench";

export interface ServiceRow {
  slug: string;
  specialty: ServiceSpecialty;
  name: string;
  /** سطر قصير تحت الاسم */
  hint: string;
  icon: ServiceIcon;
  sort: number;
  published: boolean;
}

/** عنوانا المجموعتين في الحجز، بترتيب العرض: الميزان ثم الكهرباء */
export const SERVICE_SPECIALTIES: readonly { key: ServiceSpecialty; name: string; sort: number }[] = [
  { key: "alignment", name: "الميزان", sort: 1 },
  { key: "electrical", name: "الكهرباء", sort: 2 },
];

export const SERVICES: readonly ServiceRow[] = [
  { slug: "alignment", specialty: "alignment", name: "ميزان أذرعة بالكمبيوتر", hint: "ضبط زوايا الكفرات بجهاز الكمبيوتر", icon: "crosshair", sort: 1, published: true },
  { slug: "suspension-check", specialty: "alignment", name: "فحص عضلات السيارة", hint: "فحص المقصات والمساعدات والجلب والدركسون", icon: "scanSearch", sort: 2, published: true },
  { slug: "suspension-replace", specialty: "alignment", name: "تبديل عضلات السيارة", hint: "تبديل المقصات والمساعدات والجلب، وكالة أو درجة أولى", icon: "wrench", sort: 3, published: true },

  { slug: "electrical-check", specialty: "electrical", name: "فحص كهرباء وكمبيوتر", hint: "قراءة الأعطال وفحص الكهرباء بالأجهزة", icon: "zap", sort: 4, published: true },
  { slug: "battery", specialty: "electrical", name: "بطارية", hint: "فحص البطارية وتبديلها", icon: "battery", sort: 5, published: true },
  { slug: "alternator-starter", specialty: "electrical", name: "دينمو وسلف", hint: "فحص الشحن والتشغيل وتبديل القطعة", icon: "cog", sort: 6, published: true },
  { slug: "sensors-lights-fuses", specialty: "electrical", name: "حساسات وأنوار وفيوزات", hint: "الحساسات واللمبات والفيوزات والريليهات", icon: "gauge", sort: 7, published: true },
  { slug: "tasfiya", specialty: "electrical", name: "تصفية كهرباء", hint: "عروض تجديد كهرباء لموديلات محددة", icon: "sparkles", sort: 8, published: true },
  { slug: "keys", specialty: "electrical", name: "مفاتيح وبرمجة", hint: "طقم مفاتيح جديد وبرمجته لسيارتك", icon: "key", sort: 9, published: true },
  { slug: "ac-electrical", specialty: "electrical", name: "كهرباء المكيف", hint: "قطع المكيف وكهربته", icon: "snowflake", sort: 10, published: true },
];

/** السطر الموحد تحت كل خدمة وقطعة وطقم: لا يظهر سعر في الموقع (القرار 5) */
export const PRICE_AFTER_CONFIRM = "السعر بعد التأكيد";
