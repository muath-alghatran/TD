/**
 * جداول قطع الغيار في /parts: فئات قطع الكهرباء والمكيف، وأنواع القطع بمرادفات البحث،
 * والكلمات الخارجة عن النطاق (بحثها يعطي رسالة بدل نتيجة فاضية).
 * مفاتيح الأنواع تطابق قاموس السوق في src/lib/parts-dictionary.ts حيث يوجد النوع فيه.
 * بلا أسعار: الجودتان «وكالة» و«درجة أولى» وسعرهما يتأكد في رسالة التأكيد.
 */

export type PartCategoryKey = "battery_charging" | "ignition" | "sensors" | "lights_fuses" | "motors_fans" | "ac";

export interface PartCategoryRow {
  key: PartCategoryKey;
  name: string;
  sort: number;
}

export interface PartTypeRow {
  key: string;
  category_key: PartCategoryKey;
  /** الاسم كما يقوله السوق */
  name: string;
  /** كتابات أخرى يبحث بها الناس */
  synonyms: string[];
  /** يظهر في «القطع الشائعة» */
  common: boolean;
  sort: number;
}

export const PART_CATEGORIES: readonly PartCategoryRow[] = [
  { key: "battery_charging", name: "البطارية والشحن والتشغيل", sort: 1 },
  { key: "ignition", name: "الإشعال", sort: 2 },
  { key: "sensors", name: "الحساسات والتحكم", sort: 3 },
  { key: "lights_fuses", name: "الأنوار والفيوزات", sort: 4 },
  { key: "motors_fans", name: "المراوح والموتورات الكهربائية", sort: 5 },
  { key: "ac", name: "المكيف", sort: 6 },
];

export const PART_TYPES: readonly PartTypeRow[] = [
  { key: "battery", category_key: "battery_charging", name: "بطارية", synonyms: ["بطارية سيارة", "بطاريه"], common: true, sort: 1 },
  { key: "alternator", category_key: "battery_charging", name: "دينمو", synonyms: ["دينمو كهرباء", "دينمو شحن", "مولد", "الترنيتر", "alternator"], common: true, sort: 2 },
  { key: "starter", category_key: "battery_charging", name: "سلف", synonyms: ["مارش", "دينمو تشغيل", "ستارتر", "starter"], common: true, sort: 3 },

  { key: "spark_plugs", category_key: "ignition", name: "بواجي", synonyms: ["بوجي", "بلكات", "شمعات احتراق", "بوجيهات", "spark plugs"], common: true, sort: 1 },
  { key: "coil", category_key: "ignition", name: "كويلات", synonyms: ["كويل", "كويل كهرباء", "ملف الإشعال", "ignition coil"], common: true, sort: 2 },
  { key: "plug_wires", category_key: "ignition", name: "أسلاك بواجي", synonyms: ["أسلاك البواجي", "أسلاك الإشعال"], common: false, sort: 3 },

  { key: "maf", category_key: "sensors", name: "حساس الهواء", synonyms: ["حساس هواء", "حساس كمية الهواء", "ماف", "MAF"], common: false, sort: 1 },
  { key: "throttle_body", category_key: "sensors", name: "لهاة", synonyms: ["الثروتل", "ثروتل", "بوابة الهواء", "throttle"], common: false, sort: 2 },
  { key: "sensors", category_key: "sensors", name: "حساسات", synonyms: ["حساس", "حساس أكسجين", "حساس شكمان", "حساس مكينة", "حساس حرارة", "حساس كرنك", "حساس كام"], common: false, sort: 3 },
  { key: "idle_valve", category_key: "sensors", name: "منظم هواء", synonyms: ["بلف هواء السلانسيه", "بلف السلانسيه"], common: false, sort: 4 },

  { key: "bulbs", category_key: "lights_fuses", name: "لمبات", synonyms: ["لمبة", "لمبات أنوار", "لمبة زينون", "لمبة ليد"], common: false, sort: 1 },
  { key: "fuses_relays", category_key: "lights_fuses", name: "فيوزات وريليهات", synonyms: ["فيوز", "فيوزات", "ريليه", "ريليهات", "علبة فيوزات"], common: false, sort: 2 },
  { key: "fan_switch", category_key: "lights_fuses", name: "كتاوت مروحة", synonyms: ["كتاوت", "ريليه مروحة", "ثرمو سويتش"], common: false, sort: 3 },
  { key: "horn", category_key: "lights_fuses", name: "بوري", synonyms: ["زمور", "هرن"], common: false, sort: 4 },
  { key: "clock_spring", category_key: "lights_fuses", name: "شريحة بوري", synonyms: ["كويل بوري", "شريحة دركسون", "ساعة الإيرباق"], common: false, sort: 5 },

  { key: "radiator_fan", category_key: "motors_fans", name: "مروحة لديتر", synonyms: ["مروحة الرديتر", "مروحة التبريد", "مروحة الماء"], common: false, sort: 1 },
  { key: "window_regulator", category_key: "motors_fans", name: "ماكينة قزاز", synonyms: ["منظم زجاج", "رافعة زجاج", "مكينة درايش", "ماكينة درايش"], common: false, sort: 2 },

  { key: "ac_compressor", category_key: "ac", name: "كمبروسر مكيف", synonyms: ["كمبروسر", "كمبريسر", "كومبروسر", "ضاغط المكيف"], common: true, sort: 1 },
  { key: "ac_condenser", category_key: "ac", name: "لديتر مكيف", synonyms: ["رديتر مكيف", "مكثف المكيف", "كوندنسر"], common: false, sort: 2 },
  { key: "ac_evaporator", category_key: "ac", name: "ثلاجة مكيف", synonyms: ["ثلاجة المكيف", "مبخر المكيف", "إيفابوريتر"], common: false, sort: 3 },
  { key: "ac_blower", category_key: "ac", name: "مروحة داخلية", synonyms: ["موتور المكيف الداخلي", "مروحة المقصورة", "بلوور"], common: false, sort: 4 },
  { key: "ac_fan", category_key: "ac", name: "مروحة مكيف", synonyms: ["مروحة المكثف"], common: false, sort: 5 },
  { key: "ac_valve", category_key: "ac", name: "بلف مكيف", synonyms: ["بلف تمدد", "بلف كمبروسر", "صمام التمدد"], common: false, sort: 6 },
  { key: "ac_hose", category_key: "ac", name: "لي مكيف", synonyms: ["خرطوم المكيف", "لي بارد", "لي حار"], common: false, sort: 7 },
  { key: "cabin_filter", category_key: "ac", name: "فلتر مكيف", synonyms: ["فلتر المقصورة", "فلتر هواء المكيف"], common: false, sort: 8 },
  { key: "freon", category_key: "ac", name: "فريون", synonyms: ["غاز المكيف", "تعبئة فريون"], common: false, sort: 9 },
];

/**
 * كلمات خارج التخصص: الميزان والعفشة، والميكانيكا، والسمكرة والرش والترهيم، والكفرات،
 * وقطع البدي، وقطع داخل المكينة والقير. البحث يطابقها كلمةً كاملة بعد توحيد الكتابة،
 * ولا تظهر رسالتها إلا إذا ما طابق البحث أي قطعة داخل التخصص.
 */
export const OUT_OF_SCOPE_TERMS: readonly string[] = [
  "صدام", "صدامات", "بستم", "بساتم", "مقص", "مقصات", "مساعد", "مساعدات", "كفر", "كفرات", "تواير", "إطار",
  "جنط", "جنوط", "ميزان", "ترصيص", "عفشة", "سمكرة", "رش", "دهان", "بوية", "ترهيم", "قماش", "فحمات", "فرامل",
  "هوب", "رديتر", "راديتر", "لديتر ماء", "كرسي مكينة", "قير", "جربكس", "كلتش", "شنابر", "وجه راس", "سبائك",
  "بلوف", "تيمن", "جنزير", "طرمبة زيت", "كرتير", "صوفة", "شكمان", "دبة", "رفرف", "كبوت", "باب", "شبك",
  "مراية", "زجاج", "قزاز", "زيت", "فلتر زيت", "مكينة", "دركسون", "كوع", "جوزة", "مسمار توازن", "جلبة", "رمان",
  "فلنجة", "بودي",
];

export const OUT_OF_SCOPE_MESSAGE = "تخصصنا كهرباء السيارات والمفاتيح، والقطعة هذي ما نوفرها حالياً.";
