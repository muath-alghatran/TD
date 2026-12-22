/**
 * فحص تعارض شركة السيارة مع رقم الهيكل (القرار 270، والملحق ب 16.3): يرجع vinMakeConflict كما كان عند
 * c6b5579 قبل حذفه من src/lib/vin.ts، دالة صافية للوحة وحدها. جدول رموز المصنّع (WMI) كان يُشحن في كل
 * صفحة عميل عبر garage.ts، فمكانه هنا: يُحسب في الخادم ويصل المتصفح نتيجته فقط.
 *
 * رموز المصنّع (WMI) لست ماركات — المصدر: NHTSA vPIC (GetWMIsForManufacturer ثم DecodeWMI لكل رمز،
 * جُلبت في 1 أكتوبر 2026). يدخل الرمز إذا كانت ماركته في vPIC إحدى الست وحدها، أو معها علامة شقيقة يصنّعها
 * المصنّع نفسه (مذكورة بجانب الرمز). الرموز المشتركة مع ماركة مستقلة (كيا، مازدا، بونتياك…) مستبعدة،
 * وكذلك لكزس وإنفينيتي وأكيورا وجينيسيس وحدها.
 *
 * vPIC سجل أمريكي: مصانع تايلند والهند وجنوب أفريقيا التي تورّد للخليج غائبة عنه. الرمز الغائب لا يُطلق
 * أي تنبيه (الافتراض الآمن)، فلا يُضاف رمز لم يتأكد مصدره. والتنبيه للمشرف ليراجع، لا يمنع الاعتماد.
 * أسماء الماركات كما في كتالوج السيارات (vehicles.brand_ar).
 */
import { isCompleteVin } from "@/lib/vin";

interface WmiEntry {
  make: string;
  country: string | null;
  /** ماركات أخرى في الكتالوج تحمل الرمز نفسه (علامة شقيقة أو سيارة يصنّعها المصنّع نفسه): لا تنبيه لها */
  also?: readonly string[];
}

const WMI_TABLE: Record<string, WmiEntry> = {
  // تويوتا
  "2T1": { make: "تويوتا", country: "كندا" },
  "2T3": { make: "تويوتا", country: "كندا" },
  "3TM": { make: "تويوتا", country: "المكسيك" },
  "3TY": { make: "تويوتا", country: "المكسيك" },
  "4T1": { make: "تويوتا", country: "أمريكا" },
  "4T3": { make: "تويوتا", country: "أمريكا" },
  "4T4": { make: "تويوتا", country: "أمريكا" },
  "5TB": { make: "تويوتا", country: "أمريكا" },
  "5TD": { make: "تويوتا", country: "أمريكا", also: ["لكزس"] }, // ومعها لكزس
  "5TE": { make: "تويوتا", country: "أمريكا" },
  "5TF": { make: "تويوتا", country: "أمريكا" },
  "5YF": { make: "تويوتا", country: "أمريكا" },
  "7MU": { make: "تويوتا", country: "أمريكا" },
  "7SV": { make: "تويوتا", country: "أمريكا" },
  JT2: { make: "تويوتا", country: "اليابان" },
  JT3: { make: "تويوتا", country: "اليابان" },
  JT4: { make: "تويوتا", country: "اليابان" },
  JT5: { make: "تويوتا", country: "اليابان" },
  JTD: { make: "تويوتا", country: "اليابان" },
  JTE: { make: "تويوتا", country: "اليابان", also: ["لكزس"] }, // ومعها لكزس، وسوبارو التي تصنّعها تويوتا
  JTK: { make: "تويوتا", country: "اليابان" },
  JTL: { make: "تويوتا", country: "اليابان" },
  JTM: { make: "تويوتا", country: "اليابان" }, // ومعها سوبارو التي تصنّعها تويوتا
  JTN: { make: "تويوتا", country: "اليابان" },
  NMT: { make: "تويوتا", country: "تركيا" },
  SB1: { make: "تويوتا", country: "بريطانيا" },
  VNK: { make: "تويوتا", country: "فرنسا" },
  // نيسان
  "1N4": { make: "نيسان", country: "أمريكا" }, // ومعها إنفينيتي
  "1N6": { make: "نيسان", country: "أمريكا" }, // ومعها إنفينيتي
  "3N1": { make: "نيسان", country: "المكسيك" }, // ومعها إنفينيتي
  "3N6": { make: "نيسان", country: "المكسيك", also: ["شفروليه"] }, // ومعها إنفينيتي، وشفروليه التي تصنّعها نيسان
  "3N8": { make: "نيسان", country: "المكسيك" },
  "3PC": { make: "نيسان", country: "المكسيك" }, // ومعها إنفينيتي
  "4N2": { make: "نيسان", country: "أمريكا" },
  "4N3": { make: "نيسان", country: "أمريكا" },
  "4N4": { make: "نيسان", country: "أمريكا" },
  "5BZ": { make: "نيسان", country: "أمريكا" },
  "5N1": { make: "نيسان", country: "أمريكا" }, // ومعها إنفينيتي
  JN1: { make: "نيسان", country: "اليابان" }, // ومعها إنفينيتي وداتسون
  JN3: { make: "نيسان", country: "اليابان" }, // ومعها إنفينيتي
  JN6: { make: "نيسان", country: "اليابان", also: ["شفروليه"] }, // ومعها شفروليه التي تصنّعها نيسان
  JN8: { make: "نيسان", country: "اليابان" }, // ومعها إنفينيتي
  SJK: { make: "نيسان", country: "بريطانيا" }, // ومعها إنفينيتي
  // هيونداي
  "5NM": { make: "هيونداي", country: "أمريكا" }, // ومعها جينيسيس
  "5NP": { make: "هيونداي", country: "أمريكا" },
  "5NT": { make: "هيونداي", country: "أمريكا" },
  KM8: { make: "هيونداي", country: "كوريا الجنوبية" },
  KME: { make: "هيونداي", country: null },
  KMH: { make: "هيونداي", country: "كوريا الجنوبية" }, // ومعها جينيسيس
  KMU: { make: "هيونداي", country: "كوريا الجنوبية" }, // ومعها جينيسيس
  PFD: { make: "هيونداي", country: "سنغافورة" },
  // هوندا
  "19X": { make: "هوندا", country: "أمريكا" },
  "1HG": { make: "هوندا", country: "أمريكا" },
  "2HG": { make: "هوندا", country: "كندا" },
  "2HJ": { make: "هوندا", country: "كندا" },
  "2HK": { make: "هوندا", country: "كندا" },
  "3CZ": { make: "هوندا", country: "المكسيك" },
  "3DH": { make: "هوندا", country: "المكسيك" },
  "3GP": { make: "هوندا", country: "المكسيك" },
  "3HD": { make: "هوندا", country: "المكسيك" }, // ومعها أكيورا
  "3HG": { make: "هوندا", country: "المكسيك" },
  "5FN": { make: "هوندا", country: "أمريكا" },
  "5FP": { make: "هوندا", country: "أمريكا" },
  "5J6": { make: "هوندا", country: "أمريكا" },
  "5J7": { make: "هوندا", country: "أمريكا" },
  "5KB": { make: "هوندا", country: "أمريكا" },
  "7FA": { make: "هوندا", country: "أمريكا" },
  JH1: { make: "هوندا", country: null },
  JHL: { make: "هوندا", country: null },
  JHM: { make: "هوندا", country: null },
  SHH: { make: "هوندا", country: "بريطانيا" },
  SHS: { make: "هوندا", country: "بريطانيا" },
  // فورد
  "1F1": { make: "فورد", country: "أمريكا" },
  "1F7": { make: "فورد", country: "أمريكا" },
  "1FA": { make: "فورد", country: "أمريكا" },
  "1FB": { make: "فورد", country: "أمريكا" },
  "1FC": { make: "فورد", country: "أمريكا" },
  "1FD": { make: "فورد", country: "أمريكا" },
  "1FM": { make: "فورد", country: "أمريكا" },
  "1FT": { make: "فورد", country: "أمريكا" },
  "2FA": { make: "فورد", country: "كندا" },
  "2FB": { make: "فورد", country: "أمريكا" },
  "2FC": { make: "فورد", country: "كندا" },
  "2FD": { make: "فورد", country: "كندا" },
  "2FM": { make: "فورد", country: "كندا" },
  "2FT": { make: "فورد", country: "كندا" },
  "3FA": { make: "فورد", country: "المكسيك" },
  "3FB": { make: "فورد", country: "المكسيك" },
  "3FC": { make: "فورد", country: "المكسيك" },
  "3FD": { make: "فورد", country: "المكسيك" },
  "3FE": { make: "فورد", country: "المكسيك" },
  "3FM": { make: "فورد", country: "المكسيك" },
  "3FT": { make: "فورد", country: "المكسيك" },
  "5LD": { make: "فورد", country: "أمريكا" },
  "9BF": { make: "فورد", country: "البرازيل" },
  KNJ: { make: "فورد", country: "كوريا الجنوبية" },
  MAJ: { make: "فورد", country: "الهند" },
  NM0: { make: "فورد", country: "تركيا" },
  WF0: { make: "فورد", country: "ألمانيا" },
  // جي إم سي
  "1GD": { make: "جي إم سي", country: "أمريكا" },
  "1GJ": { make: "جي إم سي", country: "أمريكا" },
  "1GK": { make: "جي إم سي", country: "أمريكا" },
  "1GT": { make: "جي إم سي", country: "أمريكا" },
  "2CT": { make: "جي إم سي", country: "أمريكا" },
  "2G0": { make: "جي إم سي", country: "كندا" },
  "2GD": { make: "جي إم سي", country: "كندا" },
  "2GH": { make: "جي إم سي", country: "كندا" },
  "2GJ": { make: "جي إم سي", country: "كندا" },
  "2GK": { make: "جي إم سي", country: "كندا" },
  "2GT": { make: "جي إم سي", country: "أمريكا" },
  "3GK": { make: "جي إم سي", country: "أمريكا" },
  "3GT": { make: "جي إم سي", country: "المكسيك" },
  "4G5": { make: "جي إم سي", country: "أمريكا" },
  "4KD": { make: "جي إم سي", country: "أمريكا" },
  "5G3": { make: "جي إم سي", country: "أمريكا" },
};

/** الماركات التي يعرفها جدول الرمز */
export const WMI_MAKES: ReadonlySet<string> = new Set(
  Object.values(WMI_TABLE).map((entry) => entry.make),
);

/** أسماء أخرى للماركة نفسها في بيانات أقدم أو كتابة حرة */
const MAKE_ALIASES: Readonly<Record<string, string>> = {
  جمس: "جي إم سي",
  "جي ام سي": "جي إم سي",
  هونداي: "هيونداي",
};

function canonicalMake(make: string): string {
  const name = make.replace(/\s+/g, " ").trim();
  return MAKE_ALIASES[name] ?? name;
}

export interface VinMake {
  make: string;
  /** بلد المصنع كما في vPIC، أو null */
  country: string | null;
  /** ماركات أخرى في الكتالوج تحمل الرمز نفسه */
  also: readonly string[];
}

/** الماركة التي يشير إليها رقم هيكل مكتمل (17 خانة بلا I وO وQ)، أو null للرمز الغائب عن الجدول */
export function vinMake(vin: string): VinMake | null {
  const value = vin.trim().toUpperCase();
  if (!isCompleteVin(value)) return null;
  const entry = WMI_TABLE[value.slice(0, 3)];
  return entry
    ? { make: entry.make, country: entry.country, also: entry.also ?? [] }
    : null;
}

/**
 * الماركة التي يشير إليها رقم هيكل مكتمل إن خالفت ماركة سيارة الطلب، وإلا null. الماركة فقط: ترميز
 * السنة في الخانة 10 غير ملزم خارج أمريكا الشمالية. بلا ماركة مختارة (سيارة كُتبت كتابة حرة) لا تنبيه.
 */
export function vinMakeConflict(
  vin: string,
  selectedMake: string | null | undefined,
): string | null {
  if (!selectedMake || !selectedMake.trim()) return null;
  const decoded = vinMake(vin);
  if (!decoded) return null;
  const chosen = canonicalMake(selectedMake);
  return decoded.make === chosen || decoded.also.includes(chosen)
    ? null
    : decoded.make;
}
