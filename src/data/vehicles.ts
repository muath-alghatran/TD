/**
 * جدول vehicles — قائمة السيارات المستهدفة (ملحق أ في docs/brief-v1.1.md، منقولة من شيت
 * السيارات المستهدفة كما هو في ٢٧ نوفمبر ٢٠٢٦): ٧٠ موديل، منها ٢٠ بأولوية A مفعّلة في
 * قطع الكهرباء ومتجر المفاتيح. كراجي يقبل كل الموديلات مع «أخرى»، وغير المفعّلة تُطلب
 * ويتأكد توفرها على واتساب.
 *
 * الصفوف بشكل جدول Supabase القادم، والصفحات تقرأها عبر src/lib/data/vehicles.ts فقط.
 */

/** مفاتيح الهيكل العشرة — لكل واحد رسمة خطية في src/components/vehicle/BodyArt.tsx */
export const BODY_TYPES = [
  { key: "sedan-small", name: "سيدان صغيرة" },
  { key: "sedan-mid", name: "سيدان متوسطة" },
  { key: "sedan-large", name: "سيدان كبيرة" },
  { key: "hatchback", name: "هاتشباك" },
  { key: "suv-small", name: "SUV صغير" },
  { key: "suv-mid", name: "SUV متوسط" },
  { key: "suv-large", name: "SUV كبير" },
  { key: "pickup", name: "بيك أب" },
  { key: "pickup-large", name: "بيك أب كبير" },
  { key: "van", name: "فان" },
] as const;

export type BodyType = (typeof BODY_TYPES)[number]["key"];

export type VehiclePriority = "A" | "B" | "C";

export interface VehicleRow {
  slug: string;
  brand_ar: string;
  model_ar: string;
  brand_en: string;
  model_en: string;
  priority: VehiclePriority;
  body: BodyType;
  /** مفعّلة في قطع الكهرباء ومتجر المفاتيح */
  enabled: boolean;
}

export const VEHICLES: readonly VehicleRow[] = [
  {"slug": "toyota-camry", "brand_ar": "تويوتا", "model_ar": "كامري", "brand_en": "Toyota", "model_en": "Camry", "priority": "A", "body": "sedan-mid", "enabled": true},
  {"slug": "toyota-yaris", "brand_ar": "تويوتا", "model_ar": "يارس", "brand_en": "Toyota", "model_en": "Yaris", "priority": "A", "body": "sedan-small", "enabled": true},
  {"slug": "toyota-corolla", "brand_ar": "تويوتا", "model_ar": "كورولا", "brand_en": "Toyota", "model_en": "Corolla", "priority": "A", "body": "sedan-mid", "enabled": true},
  {"slug": "toyota-hilux", "brand_ar": "تويوتا", "model_ar": "هايلكس", "brand_en": "Toyota", "model_en": "Hilux", "priority": "A", "body": "pickup", "enabled": true},
  {"slug": "toyota-land-cruiser", "brand_ar": "تويوتا", "model_ar": "لاندكروزر", "brand_en": "Toyota", "model_en": "Land Cruiser", "priority": "A", "body": "suv-large", "enabled": true},
  {"slug": "toyota-rav4", "brand_ar": "تويوتا", "model_ar": "راف فور", "brand_en": "Toyota", "model_en": "RAV4", "priority": "A", "body": "suv-mid", "enabled": true},
  {"slug": "toyota-prado", "brand_ar": "تويوتا", "model_ar": "برادو", "brand_en": "Toyota", "model_en": "Prado", "priority": "A", "body": "suv-mid", "enabled": true},
  {"slug": "toyota-land-cruiser-70", "brand_ar": "تويوتا", "model_ar": "لاندكروزر 70 (شاص)", "brand_en": "Toyota", "model_en": "Land Cruiser 70", "priority": "A", "body": "pickup", "enabled": true},
  {"slug": "hyundai-accent", "brand_ar": "هيونداي", "model_ar": "أكسنت", "brand_en": "Hyundai", "model_en": "Accent", "priority": "A", "body": "sedan-small", "enabled": true},
  {"slug": "hyundai-elantra", "brand_ar": "هيونداي", "model_ar": "إلنترا", "brand_en": "Hyundai", "model_en": "Elantra", "priority": "A", "body": "sedan-mid", "enabled": true},
  {"slug": "hyundai-sonata", "brand_ar": "هيونداي", "model_ar": "سوناتا", "brand_en": "Hyundai", "model_en": "Sonata", "priority": "A", "body": "sedan-mid", "enabled": true},
  {"slug": "hyundai-tucson", "brand_ar": "هيونداي", "model_ar": "توسان", "brand_en": "Hyundai", "model_en": "Tucson", "priority": "A", "body": "suv-mid", "enabled": true},
  {"slug": "kia-picanto", "brand_ar": "كيا", "model_ar": "بيكانتو", "brand_en": "Kia", "model_en": "Picanto", "priority": "A", "body": "hatchback", "enabled": true},
  {"slug": "kia-pegas", "brand_ar": "كيا", "model_ar": "بيجاس", "brand_en": "Kia", "model_en": "Pegas", "priority": "A", "body": "sedan-small", "enabled": true},
  {"slug": "ford-taurus", "brand_ar": "فورد", "model_ar": "توروس", "brand_en": "Ford", "model_en": "Taurus", "priority": "A", "body": "sedan-large", "enabled": true},
  {"slug": "nissan-sunny", "brand_ar": "نيسان", "model_ar": "صني", "brand_en": "Nissan", "model_en": "Sunny", "priority": "A", "body": "sedan-small", "enabled": true},
  {"slug": "nissan-patrol", "brand_ar": "نيسان", "model_ar": "باترول", "brand_en": "Nissan", "model_en": "Patrol", "priority": "A", "body": "suv-large", "enabled": true},
  {"slug": "chevrolet-tahoe", "brand_ar": "شفروليه", "model_ar": "تاهو", "brand_en": "Chevrolet", "model_en": "Tahoe", "priority": "A", "body": "suv-large", "enabled": true},
  {"slug": "gmc-yukon", "brand_ar": "جي إم سي", "model_ar": "يوكن", "brand_en": "GMC", "model_en": "Yukon", "priority": "A", "body": "suv-large", "enabled": true},
  {"slug": "honda-accord", "brand_ar": "هوندا", "model_ar": "أكورد", "brand_en": "Honda", "model_en": "Accord", "priority": "A", "body": "sedan-mid", "enabled": true},
  {"slug": "toyota-fortuner", "brand_ar": "تويوتا", "model_ar": "فورتشنر", "brand_en": "Toyota", "model_en": "Fortuner", "priority": "B", "body": "suv-mid", "enabled": false},
  {"slug": "toyota-avalon", "brand_ar": "تويوتا", "model_ar": "أفالون", "brand_en": "Toyota", "model_en": "Avalon", "priority": "B", "body": "sedan-large", "enabled": false},
  {"slug": "toyota-hiace", "brand_ar": "تويوتا", "model_ar": "هايس", "brand_en": "Toyota", "model_en": "Hiace", "priority": "B", "body": "van", "enabled": false},
  {"slug": "toyota-corolla-cross", "brand_ar": "تويوتا", "model_ar": "كورولا كروس", "brand_en": "Toyota", "model_en": "Corolla Cross", "priority": "B", "body": "suv-small", "enabled": false},
  {"slug": "hyundai-azera", "brand_ar": "هيونداي", "model_ar": "أزيرا", "brand_en": "Hyundai", "model_en": "Azera", "priority": "B", "body": "sedan-large", "enabled": false},
  {"slug": "hyundai-santa-fe", "brand_ar": "هيونداي", "model_ar": "سنتافي", "brand_en": "Hyundai", "model_en": "Santa Fe", "priority": "B", "body": "suv-mid", "enabled": false},
  {"slug": "hyundai-creta", "brand_ar": "هيونداي", "model_ar": "كريتا", "brand_en": "Hyundai", "model_en": "Creta", "priority": "B", "body": "suv-small", "enabled": false},
  {"slug": "kia-cerato", "brand_ar": "كيا", "model_ar": "سيراتو", "brand_en": "Kia", "model_en": "Cerato", "priority": "B", "body": "sedan-mid", "enabled": false},
  {"slug": "kia-k5", "brand_ar": "كيا", "model_ar": "K5 (أوبتيما)", "brand_en": "Kia", "model_en": "K5 (Optima)", "priority": "B", "body": "sedan-mid", "enabled": false},
  {"slug": "kia-sportage", "brand_ar": "كيا", "model_ar": "سبورتاج", "brand_en": "Kia", "model_en": "Sportage", "priority": "B", "body": "suv-mid", "enabled": false},
  {"slug": "kia-sorento", "brand_ar": "كيا", "model_ar": "سورينتو", "brand_en": "Kia", "model_en": "Sorento", "priority": "B", "body": "suv-mid", "enabled": false},
  {"slug": "ford-expedition", "brand_ar": "فورد", "model_ar": "إكسبدشن", "brand_en": "Ford", "model_en": "Expedition", "priority": "B", "body": "suv-large", "enabled": false},
  {"slug": "ford-explorer", "brand_ar": "فورد", "model_ar": "إكسبلورر", "brand_en": "Ford", "model_en": "Explorer", "priority": "B", "body": "suv-mid", "enabled": false},
  {"slug": "ford-f-150", "brand_ar": "فورد", "model_ar": "F-150", "brand_en": "Ford", "model_en": "F-150", "priority": "B", "body": "pickup-large", "enabled": false},
  {"slug": "nissan-altima", "brand_ar": "نيسان", "model_ar": "ألتيما", "brand_en": "Nissan", "model_en": "Altima", "priority": "B", "body": "sedan-mid", "enabled": false},
  {"slug": "nissan-x-trail", "brand_ar": "نيسان", "model_ar": "إكس تريل", "brand_en": "Nissan", "model_en": "X-Trail", "priority": "B", "body": "suv-mid", "enabled": false},
  {"slug": "nissan-navara", "brand_ar": "نيسان", "model_ar": "نافارا", "brand_en": "Nissan", "model_en": "Navara", "priority": "B", "body": "pickup", "enabled": false},
  {"slug": "nissan-pathfinder", "brand_ar": "نيسان", "model_ar": "باثفايندر", "brand_en": "Nissan", "model_en": "Pathfinder", "priority": "B", "body": "suv-mid", "enabled": false},
  {"slug": "chevrolet-silverado", "brand_ar": "شفروليه", "model_ar": "سلفرادو", "brand_en": "Chevrolet", "model_en": "Silverado", "priority": "B", "body": "pickup-large", "enabled": false},
  {"slug": "chevrolet-caprice", "brand_ar": "شفروليه", "model_ar": "كابرس", "brand_en": "Chevrolet", "model_en": "Caprice", "priority": "B", "body": "sedan-large", "enabled": false},
  {"slug": "chevrolet-malibu", "brand_ar": "شفروليه", "model_ar": "ماليبو", "brand_en": "Chevrolet", "model_en": "Malibu", "priority": "B", "body": "sedan-mid", "enabled": false},
  {"slug": "gmc-sierra", "brand_ar": "جي إم سي", "model_ar": "سييرا", "brand_en": "GMC", "model_en": "Sierra", "priority": "B", "body": "pickup-large", "enabled": false},
  {"slug": "honda-civic", "brand_ar": "هوندا", "model_ar": "سيفيك", "brand_en": "Honda", "model_en": "Civic", "priority": "B", "body": "sedan-mid", "enabled": false},
  {"slug": "honda-cr-v", "brand_ar": "هوندا", "model_ar": "CR-V", "brand_en": "Honda", "model_en": "CR-V", "priority": "B", "body": "suv-mid", "enabled": false},
  {"slug": "isuzu-d-max", "brand_ar": "إيسوزو", "model_ar": "دي ماكس", "brand_en": "Isuzu", "model_en": "D-Max", "priority": "B", "body": "pickup", "enabled": false},
  {"slug": "suzuki-dzire", "brand_ar": "سوزوكي", "model_ar": "ديزاير", "brand_en": "Suzuki", "model_en": "Dzire", "priority": "B", "body": "sedan-small", "enabled": false},
  {"slug": "mazda-6", "brand_ar": "مازدا", "model_ar": "مازدا 6", "brand_en": "Mazda", "model_en": "Mazda 6", "priority": "B", "body": "sedan-mid", "enabled": false},
  {"slug": "mazda-cx-5", "brand_ar": "مازدا", "model_ar": "CX-5", "brand_en": "Mazda", "model_en": "CX-5", "priority": "B", "body": "suv-mid", "enabled": false},
  {"slug": "lexus-lx", "brand_ar": "لكزس", "model_ar": "LX", "brand_en": "Lexus", "model_en": "LX", "priority": "B", "body": "suv-large", "enabled": false},
  {"slug": "lexus-es", "brand_ar": "لكزس", "model_ar": "ES", "brand_en": "Lexus", "model_en": "ES", "priority": "B", "body": "sedan-mid", "enabled": false},
  {"slug": "lexus-gx", "brand_ar": "لكزس", "model_ar": "GX", "brand_en": "Lexus", "model_en": "GX", "priority": "B", "body": "suv-mid", "enabled": false},
  {"slug": "mitsubishi-lancer", "brand_ar": "ميتسوبيشي", "model_ar": "لانسر", "brand_en": "Mitsubishi", "model_en": "Lancer", "priority": "B", "body": "sedan-mid", "enabled": false},
  {"slug": "mitsubishi-pajero", "brand_ar": "ميتسوبيشي", "model_ar": "باجيرو", "brand_en": "Mitsubishi", "model_en": "Pajero", "priority": "B", "body": "suv-mid", "enabled": false},
  {"slug": "mitsubishi-l200", "brand_ar": "ميتسوبيشي", "model_ar": "L200", "brand_en": "Mitsubishi", "model_en": "L200", "priority": "B", "body": "pickup", "enabled": false},
  {"slug": "toyota-urban-cruiser", "brand_ar": "تويوتا", "model_ar": "أوربان كروزر", "brand_en": "Toyota", "model_en": "Urban Cruiser", "priority": "C", "body": "suv-small", "enabled": false},
  {"slug": "hyundai-h1-staria", "brand_ar": "هيونداي", "model_ar": "H-1 / ستاريا", "brand_en": "Hyundai", "model_en": "H-1 / Staria", "priority": "C", "body": "van", "enabled": false},
  {"slug": "kia-seltos", "brand_ar": "كيا", "model_ar": "سيلتوس", "brand_en": "Kia", "model_en": "Seltos", "priority": "C", "body": "suv-small", "enabled": false},
  {"slug": "chevrolet-suburban", "brand_ar": "شفروليه", "model_ar": "سوبربان", "brand_en": "Chevrolet", "model_en": "Suburban", "priority": "C", "body": "suv-large", "enabled": false},
  {"slug": "suzuki-swift", "brand_ar": "سوزوكي", "model_ar": "سويفت", "brand_en": "Suzuki", "model_en": "Swift", "priority": "C", "body": "hatchback", "enabled": false},
  {"slug": "suzuki-ciaz", "brand_ar": "سوزوكي", "model_ar": "سياز", "brand_en": "Suzuki", "model_en": "Ciaz", "priority": "C", "body": "sedan-small", "enabled": false},
  {"slug": "mazda-cx-9", "brand_ar": "مازدا", "model_ar": "CX-9", "brand_en": "Mazda", "model_en": "CX-9", "priority": "C", "body": "suv-mid", "enabled": false},
  {"slug": "mitsubishi-attrage", "brand_ar": "ميتسوبيشي", "model_ar": "أتراج", "brand_en": "Mitsubishi", "model_en": "Attrage", "priority": "C", "body": "sedan-small", "enabled": false},
  {"slug": "changan-alsvin", "brand_ar": "شانجان", "model_ar": "السفن", "brand_en": "Changan", "model_en": "Alsvin", "priority": "C", "body": "sedan-small", "enabled": false},
  {"slug": "changan-cs35", "brand_ar": "شانجان", "model_ar": "CS35", "brand_en": "Changan", "model_en": "CS35", "priority": "C", "body": "suv-small", "enabled": false},
  {"slug": "changan-cs75", "brand_ar": "شانجان", "model_ar": "CS75", "brand_en": "Changan", "model_en": "CS75", "priority": "C", "body": "suv-mid", "enabled": false},
  {"slug": "mg-5", "brand_ar": "إم جي", "model_ar": "MG5", "brand_en": "MG", "model_en": "MG5", "priority": "C", "body": "sedan-mid", "enabled": false},
  {"slug": "mg-zs", "brand_ar": "إم جي", "model_ar": "ZS", "brand_en": "MG", "model_en": "ZS", "priority": "C", "body": "suv-small", "enabled": false},
  {"slug": "haval-h6", "brand_ar": "هافال", "model_ar": "H6", "brand_en": "Haval", "model_en": "H6", "priority": "C", "body": "suv-mid", "enabled": false},
  {"slug": "jetour-t2", "brand_ar": "جيتور", "model_ar": "T2", "brand_en": "Jetour", "model_en": "T2", "priority": "C", "body": "suv-mid", "enabled": false},
  {"slug": "geely-emgrand", "brand_ar": "جيلي", "model_ar": "إمجراند", "brand_en": "Geely", "model_en": "Emgrand", "priority": "C", "body": "sedan-mid", "enabled": false},
];
