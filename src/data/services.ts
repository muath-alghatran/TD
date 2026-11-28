/**
 * جدول services — خدمات الحجز في /booking (والرابط ‎?service=<slug>‎ يختار الخدمة مسبقاً).
 * التخصص: كهرباء السيارات والمفاتيح، والمكيف (قطعه وكهربته). بلا أسعار: المبلغ يثبّته
 * المشرف عند الاعتماد ويصل العميل في رسالة التأكيد.
 */

export type ServiceIcon = "zap" | "battery" | "cog" | "gauge" | "sparkles" | "key" | "snowflake";

export interface ServiceRow {
  slug: string;
  name: string;
  /** سطر قصير تحت الاسم */
  hint: string;
  icon: ServiceIcon;
  sort: number;
  published: boolean;
}

export const SERVICES: readonly ServiceRow[] = [
  { slug: "electrical-check", name: "فحص كهرباء وكمبيوتر", hint: "قراءة الأعطال وفحص الكهرباء بالأجهزة", icon: "zap", sort: 1, published: true },
  { slug: "battery", name: "بطارية", hint: "فحص البطارية وتبديلها", icon: "battery", sort: 2, published: true },
  { slug: "alternator-starter", name: "دينمو وسلف", hint: "فحص الشحن والتشغيل وتبديل القطعة", icon: "cog", sort: 3, published: true },
  { slug: "sensors-lights-fuses", name: "حساسات وأنوار وفيوزات", hint: "الحساسات واللمبات والفيوزات والريليهات", icon: "gauge", sort: 4, published: true },
  { slug: "tasfiya", name: "تصفية كهرباء", hint: "عروض تجديد كهرباء لموديلات محددة", icon: "sparkles", sort: 5, published: true },
  { slug: "keys", name: "مفاتيح وبرمجة", hint: "مفتاح جديد وبرمجته لسيارتك", icon: "key", sort: 6, published: true },
  { slug: "ac-electrical", name: "كهرباء المكيف", hint: "قطع المكيف وكهربته", icon: "snowflake", sort: 7, published: true },
];
