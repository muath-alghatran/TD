/**
 * جداول عروض «تصفية الكهرباء» (الخطوة 5): أربعة عروض بنفس روابط باقات الترهيم السابقة
 * (/packages/<slug>)، والقطع الجديدة وشغل اليد وخطوات «كيف تتم» مشتركة بينها.
 *
 * الأسعار بالهللة لكل جودة، وكلها null الآن: البطاقة تقول «السعر بعد الفحص»، وشارة
 * «سعر شامل ثابت» تظهر فقط حين يتحدد السعر. الصورة الحقيقية من
 * public/media/tasfiya/<slug>.webp، وبديلها رسمة نوع الهيكل لين توصل الصورة.
 */
import type { GradeKey } from "./grades";
import type { PartCategoryKey } from "./part-categories";

export interface TasfiyaOfferRow {
  slug: string;
  title: string;
  /** من src/data/vehicles.ts */
  vehicle_slug: string;
  year_from: number;
  year_to: number;
  /** بالهللة لكل جودة — null = «السعر بعد الفحص» */
  prices: Record<GradeKey, number | null>;
  published: boolean;
  sort: number;
}

export interface TasfiyaPartRow {
  key: string;
  name: string;
  /** متى تُبدَّل */
  note: string;
  /** فئة الضمان في src/data/warranty-rules.ts */
  category_key: PartCategoryKey;
}

export interface TasfiyaStepRow {
  n: number;
  text: string;
}

export const TASFIYA_OFFERS: readonly TasfiyaOfferRow[] = [
  { slug: "landcruiser-2008-2015", title: "تصفية كهرباء لاندكروزر", vehicle_slug: "toyota-land-cruiser", year_from: 2008, year_to: 2015, prices: { agency: null, first: null }, published: true, sort: 1 },
  { slug: "accord-2013-2017", title: "تصفية كهرباء أكورد", vehicle_slug: "honda-accord", year_from: 2013, year_to: 2017, prices: { agency: null, first: null }, published: true, sort: 2 },
  { slug: "lexus-lx-2016-2019", title: "تصفية كهرباء لكزس LX", vehicle_slug: "lexus-lx", year_from: 2016, year_to: 2019, prices: { agency: null, first: null }, published: true, sort: 3 },
  { slug: "patrol-2010-2024", title: "تصفية كهرباء باترول", vehicle_slug: "nissan-patrol", year_from: 2010, year_to: 2024, prices: { agency: null, first: null }, published: true, sort: 4 },
];

/** سطر الشمول في البطاقة */
export const TASFIYA_INCLUDES_LINE = "فحص كهرباء كامل، وبواجي جديدة، وتنظيف اللهاة وحساس الهواء";

/** القطع الجديدة — كل قطعة بالجودتين */
export const TASFIYA_PARTS: readonly TasfiyaPartRow[] = [
  { key: "spark_plugs", name: "بواجي", note: "وعددها حسب سلندرات المكينة", category_key: "ignition" },
  { key: "coil", name: "كويلات", note: "إذا احتاجت بعد الفحص", category_key: "ignition" },
  { key: "battery", name: "بطارية", note: "إذا ضعفت بعد الفحص", category_key: "battery_charging" },
  { key: "fuses_bulbs", name: "فيوزات وريليهات ولمبات", note: "حسب الحاجة", category_key: "lights_fuses" },
];

/** شغل اليد */
export const TASFIYA_LABOR: readonly string[] = [
  "فحص كمبيوتر شامل وقراءة الأعطال قبل الشغل وبعده",
  "فحص البطارية والدينمو والسلف بالأجهزة",
  "تنظيف أطراف البطارية ونقاط الأرضي",
  "تنظيف اللهاة (الثروتل) وحساس الهواء",
  "فحص الحساسات والأنوار والفيوزات",
  "فحص كهرباء المكيف وتنظيف الثلاجة",
  "مسح الأعطال وتجربة السيارة",
];

/** «كيف تتم» — خطوات متسلسلة */
export const TASFIYA_STEPS: readonly TasfiyaStepRow[] = [
  { n: 1, text: "فحص كهرباء كامل في المركز" },
  { n: 2, text: "تأكيد اللي يحتاج تبديل والسعر معك" },
  { n: 3, text: "التنفيذ بالصور" },
  { n: 4, text: "التسليم مع الكشفية" },
];
