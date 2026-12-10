/**
 * جدول part_types — كل أنواع القطع بأعمدة لوحة التحكم (برومت v2.0، القسم 4): النظام، ونقطة
 * المخطط، والشكل، والصورة، والنشر. المصدر قاموس السوق (src/lib/parts-dictionary.ts، 127 نوعاً)
 * ومعه سبعة أنواع يبيعها الموقع وليست في القاموس (حساس الهواء، اللهاة، اللمبات، الفيوزات، والعكس
 * والصليبة والبخاخات).
 *
 * قاعدة النطاق: يُنشر كل القاموس ما عدا ثلاثاً — داخل المكينة، داخل القير، البدي. كراسي المكينة
 * والقير، والسيور، والتبريد، والفرامل، والوقود والعادم كلها داخل النطاق. والقطع الحدّية (الكلتش،
 * جنزير وسير التيمن، المرايات والزجاج، الكفرات والجنوط) تبقى غير منشورة حتى يقررها المالك.
 * القوائم تحت هي القاعدة مكتوبة مفتاحاً مفتاحاً، ليغيّرها المالك من لوحة التحكم لاحقاً.
 */
import { PART_TYPES as DICTIONARY } from "@/lib/parts-dictionary";
import type { PartCategoryKey } from "./part-categories";
import { PART_CATEGORIES } from "./part-categories";
import type { PartSystemKey } from "./part-systems";

/** نقاط مخطط السيارة العشر — جدولها في src/data/diagram-zones.ts */
export type DiagramZoneId = "z1" | "z2" | "z3" | "z4" | "z5" | "z6" | "z7" | "z8" | "z9" | "z10";

/** لماذا النوع غير منشور */
export type PartScopeNote = "inside_engine" | "inside_gearbox" | "body" | "borderline";

export interface PartTypeRow {
  key: string;
  category_key: PartCategoryKey;
  /** null لغير المنشور */
  system: PartSystemKey | null;
  /** الاسم كما يقوله السوق */
  name: string;
  /** كتابات أخرى يبحث بها الناس */
  synonyms: string[];
  /** يظهر في صف «القطع الشائعة» */
  common: boolean;
  /** نقطته في مخطط السيارة، أو null لما ليس له موضع مرسوم */
  zone_id: DiagramZoneId | null;
  /** أقرب نقطة لما ليس له موضع مرسوم: صفحته تعرض منطقة النقطة كلها في «مكانها في السيارة». null لما له zone_id ولما لا منطقة واضحة له */
  near_zone_id: DiagramZoneId | null;
  /** شكله: مفتاح في src/lib/part-icons.ts، أو null فيظهر شكل نظامه */
  glyph: string | null;
  /** صورته الحقيقية — تُرفع من لوحة التحكم */
  image_url: string | null;
  published: boolean;
  /** سبب عدم النشر، أو null للمنشور */
  scope_note: PartScopeNote | null;
  sort: number;
}

/** داخل المكينة: الوجيه والصوف وما يُفتح له المحرك */
const INSIDE_ENGINE: readonly string[] = [
  "misc_gasket", "head_gasket", "gasket_set", "valve_cover_gasket", "lifters", "valves", "main_bearings", "rod_bearings",
  "thrust_washer", "con_rod", "pistons", "rings", "liners", "oil_pump", "oil_pan", "oil_seal", "engine_misc", "engine_assembly",
];

/** داخل القير */
const INSIDE_GEARBOX: readonly string[] = ["trans_filter", "trans_pan", "gearbox_assembly"];

/** القطع الحدّية: غير منشورة حتى يقررها المالك، وبحثها يعطي رسالة خارج النطاق */
export const BORDERLINE_PART_KEYS: readonly string[] = [
  "clutch_disc", "clutch_cover", "clutch_cylinder", "timing_chain", "timing_belt", "mirror", "mirror_glass", "windshield", "tires", "rims",
];

/** فئة البدي كلها خارج النطاق، ما عدا ماكينة القزاز: موتور كهربائي يبيعه الموقع من قبل */
const BODY_KEPT: readonly string[] = ["window_regulator"];

/**
 * قطع تُعرض في فئة غير فئتها في القاموس: فلتر المكيف مع المكيف، وماكينة القزاز ومنظم الهواء مع
 * الكهرباء (كما في الموقع من قبل)، وكرسي القير مع كراسي المكينة، وزيت القير مع الزيوت.
 */
const CATEGORY_OVERRIDE: Readonly<Record<string, PartCategoryKey>> = {
  cabin_filter: "ac",
  window_regulator: "electrical",
  idle_valve: "electrical",
  trans_mount: "engine",
  trans_oil: "filters",
};

/** أسماء الموقع ومرادفاته لما يبيعه من قبل — تتقدم على القاموس */
const SITE_NAMES: Readonly<Record<string, { name: string; synonyms: string[] }>> = {
  battery: { name: "بطارية", synonyms: ["بطارية سيارة", "بطاريه", "battery"] },
  alternator: { name: "دينمو", synonyms: ["دينمو كهرباء", "دينمو شحن", "مولد", "الترنيتر", "alternator"] },
  starter: { name: "سلف", synonyms: ["مارش", "دينمو تشغيل", "ستارتر", "starter"] },
  spark_plugs: { name: "بواجي", synonyms: ["بوجي", "بلكات", "شمعات احتراق", "بوجيهات", "spark plugs"] },
  coil: { name: "كويلات", synonyms: ["كويل", "كويل كهرباء", "ملف الإشعال", "ignition coil"] },
  sensors: { name: "حساسات", synonyms: ["حساس", "حساس أكسجين", "حساس شكمان", "حساس مكينة", "حساس حرارة", "حساس كرنك", "حساس كام"] },
  idle_valve: { name: "منظم هواء", synonyms: ["بلف هواء السلانسيه", "بلف السلانسيه"] },
  window_regulator: { name: "ماكينة قزاز", synonyms: ["منظم زجاج", "رافعة زجاج", "مكينة درايش", "ماكينة درايش"] },
  ac_compressor: { name: "كمبروسر مكيف", synonyms: ["كمبروسر", "كمبريسر", "كومبروسر", "ضاغط المكيف"] },
};

/**
 * مرادفات يضيفها الموقع فوق مرادفات القاموس (برومت v2.1، القسم 7): كلمات سوق كان بحثها بلا نتيجة.
 * المرادف المكتوب وحده («سفايف»، «أذرعة»، «ليات») يذهب لأشيع قطعة في عائلته فتطلع أول النتائج،
 * وبقية العائلة بمرادف من كلمتين («سفايف خلفية») فتطلع بعدها.
 */
const SITE_SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  front_pads: ["سفايف", "سفايف أمامية", "سفيفة"],
  rear_pads: ["سفايف خلفية"],
  front_arm: ["أذرعة", "أذرعة أمامية"],
  rear_arm: ["أذرعة خلفية"],
  inner_tie_rod: ["أذرعة دركسون"],
  ac_hose: ["ليات", "ليات مكيف"],
  air_hose: ["ليات هواء"],
  radiator_hose: ["ليات رديتر"],
  brake_misc: ["ماستر فرامل", "ماستر"],
};

/**
 * أنواع يبيعها الموقع وليست في قاموس السوق. الثلاثة الأخيرة (برومت v2.1، القسم 7) ليست داخل
 * المكينة ولا داخل القير ولا من البدي، فهي داخل النطاق بقاعدته: بلا نقطة في المخطط ولا شكل ولا
 * صورة، وسعرها وضمانها يعبّيهما المالك كبقية القطع.
 */
const SITE_ONLY: readonly { key: string; category_key: PartCategoryKey; name: string; synonyms: string[] }[] = [
  { key: "maf", category_key: "electrical", name: "حساس الهواء", synonyms: ["حساس هواء", "حساس كمية الهواء", "ماف", "MAF"] },
  { key: "throttle_body", category_key: "electrical", name: "لهاة", synonyms: ["الثروتل", "ثروتل", "بوابة الهواء", "throttle"] },
  { key: "fuses_relays", category_key: "electrical", name: "فيوزات وريليهات", synonyms: ["فيوز", "فيوزات", "ريليه", "ريليهات", "علبة فيوزات"] },
  { key: "bulbs", category_key: "lights", name: "لمبات", synonyms: ["لمبة", "لمبات أنوار", "لمبة زينون", "لمبة ليد"] },
  { key: "cv_axle", category_key: "suspension", name: "عكس", synonyms: ["عكوس", "عكس أمامي", "عكس خلفي", "عمود عكس", "راس عكس"] },
  { key: "u_joint", category_key: "suspension", name: "صليبة", synonyms: ["صلايب", "صليبة عمود", "صليبة دركسون"] },
  { key: "injectors", category_key: "fuel", name: "بخاخات", synonyms: ["بخاخ", "بخاخ بنزين", "بخاخات بنزين", "انجكتر"] },
];

/** صف «القطع الشائعة» بترتيبه */
const COMMON: readonly string[] = [
  "battery", "alternator", "starter", "spark_plugs", "coil", "ac_compressor", "front_shocks", "front_arm", "front_pads", "headlamp",
];

/**
 * نقطة كل قطعة لها موضع مرسوم في المخطط (docs/design/v2/vehicle-diagram.html). اللمبات نقطتها
 * الأساسية الأنوار الأمامية وتظهر كذلك في الخلفية — القائمة الكاملة لكل نقطة في src/data/diagram-zones.ts.
 */
const ZONE_OF: Readonly<Record<string, DiagramZoneId>> = {
  battery: "z1", alternator: "z1", starter: "z1", coil: "z1", spark_plugs: "z1", fuses_relays: "z1",
  headlamp: "z2", fog_lamp: "z2", bulbs: "z2",
  tail_lamp: "z3",
  ac_compressor: "z4", ac_condenser: "z4", ac_evaporator: "z4", ac_blower: "z4", ac_valve: "z4", cabin_filter: "z4",
  radiator: "z5", radiator_fan: "z5", coolant_tank: "z5", water_pump: "z5", drive_belt: "z5", belt_tensioner: "z5",
  engine_mount: "z6", trans_mount: "z6",
  front_shocks: "z7", strut_mount: "z7", front_arm: "z7", ball_joint: "z7", stab_link: "z7", steering_rack: "z7", inner_tie_rod: "z7",
  rear_shocks: "z8", rear_arm: "z8", wheel_bearing: "z8",
  rear_pads: "z9", brake_disc: "z9", front_pads: "z9", brake_misc: "z9",
  fuel_pump: "z10", fuel_filter: "z10", catalytic: "z10", exhaust: "z10",
};

/**
 * قطع منشورة بلا موضع مرسوم في المخطط لكن منطقتها واضحة: صفحة القطعة تضيء منطقة النقطة كلها بدل
 * موضع بعينه. لا تدخل قائمة قطع النقطة في المخطط (diagram-zones.ts)، فالمخطط يعرض ما له شكل وموضع.
 * الباقي بلا منطقة بين العشر (زيوت وفلاتر المكينة، حساسات متفرقة، ما داخل المقصورة والأبواب، الهوب)
 * يبقى null حتى يقرره المالك.
 */
const NEAR_ZONE: Readonly<Record<string, DiagramZoneId>> = {
  plug_wires: "z1", fan_switch: "z1",
  headlamp_bracket: "z2", fog_cover: "z2",
  ac_hose: "z4", ac_fan: "z4", ac_misc: "z4", freon: "z4",
  radiator_hose: "z5", thermostat: "z5", thermo_housing: "z5", idler_pulley: "z5", crank_pulley: "z5",
  arm_bushing: "z7", stab_bushing: "z7", tie_rod_end: "z7",
};

function scopeNote(key: string, category: PartCategoryKey): PartScopeNote | null {
  if (BORDERLINE_PART_KEYS.includes(key)) return "borderline";
  if (INSIDE_ENGINE.includes(key)) return "inside_engine";
  if (INSIDE_GEARBOX.includes(key)) return "inside_gearbox";
  if (category === "body" && !BODY_KEPT.includes(key)) return "body";
  return null;
}

function buildPartTypes(): PartTypeRow[] {
  const systemOf = new Map(PART_CATEGORIES.map((c) => [c.key, c.system]));
  const source = [
    ...DICTIONARY.map((d) => ({ key: d.key, category_key: d.category as PartCategoryKey, name: d.name, synonyms: [...d.synonyms], weight: d.sourceRows })),
    ...SITE_ONLY.map((s) => ({ ...s, weight: 0 })),
  ];
  const rows = source.map((s) => {
    const note = scopeNote(s.key, s.category_key);
    const category_key = note ? s.category_key : (CATEGORY_OVERRIDE[s.key] ?? s.category_key);
    const site = SITE_NAMES[s.key];
    const commonAt = COMMON.indexOf(s.key);
    return {
      row: {
        key: s.key,
        category_key,
        system: note ? null : (systemOf.get(category_key) ?? null),
        name: site?.name ?? s.name,
        synonyms: [...new Set([...(site?.synonyms ?? s.synonyms), ...(SITE_SYNONYMS[s.key] ?? [])])],
        common: !note && commonAt >= 0,
        zone_id: note ? null : (ZONE_OF[s.key] ?? null),
        near_zone_id: note || s.key in ZONE_OF ? null : (NEAR_ZONE[s.key] ?? null),
        glyph: !note && s.key in ZONE_OF ? s.key : null,
        image_url: null,
        published: note === null,
        scope_note: note,
        sort: 0,
      } satisfies PartTypeRow,
      // الشائعة أولاً بترتيب صفها، ثم الأكثر طلباً في السوق
      order: commonAt >= 0 ? commonAt - COMMON.length : -s.weight / 1000,
    };
  });
  const perCategory = new Map<string, number>();
  return rows
    .sort((a, b) => a.order - b.order)
    .map(({ row }) => {
      const n = (perCategory.get(row.category_key) ?? 0) + 1;
      perCategory.set(row.category_key, n);
      return { ...row, sort: n };
    });
}

export const PART_TYPES: readonly PartTypeRow[] = buildPartTypes();
