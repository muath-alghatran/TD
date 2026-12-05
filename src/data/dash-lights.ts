/**
 * جدول dash_lights — دليل لمبات الطبلون في «وش تحس في سيارتك؟» (برومت v2.0، القسم 7). رموز
 * عامة لا شعار فيها. اللون يحدد التصرف: الحمراء (الزيت، الحرارة، الفرامل) «وقّف واطلب سطحة»،
 * والصفراء «احجز فحص».
 *
 * نصوص مبدئية (8 لمبات): تنتظر مراجعة المالك، ومسرودة في docs/report-v2.0.md. ملاحظة للمراجعة:
 * لمبتا البطارية والوسادة الهوائية حمراوان في أغلب السيارات، وصُنّفتا هنا صفراوين لأن تصرفهما
 * «احجز فحص» حسب نص البرومت.
 */

export type DashLightColor = "red" | "yellow";

/** مفتاح رسم الرمز في src/components/symptoms/DashLightIcon.tsx */
export type DashLightSymbol = "battery" | "engine" | "temperature" | "oil" | "brakes" | "abs" | "airbag" | "tyre-pressure";

export interface DashLightRow {
  id: DashLightSymbol;
  name: string;
  color: DashLightColor;
  /** وش تعني */
  meaning: string;
  /** وش تسوي */
  action: string;
  /** خدمة الحجز للصفراء — من src/data/services.ts. الحمراء تروح لطلب السطحة */
  service_slug: string | null;
  sort: number;
}

/** هل تكمّل ولا توقف — حسب اللون */
export const DASH_LIGHT_COLORS: Readonly<Record<DashLightColor, { name: string; drive: string; action: string }>> = {
  red: { name: "حمراء", drive: "لا تكمّل", action: "وقّف واطلب سطحة" },
  yellow: { name: "صفراء", drive: "تقدر تكمّل بهدوء", action: "احجز فحص" },
};

export const DASH_LIGHTS: readonly DashLightRow[] = [
  { id: "battery", name: "البطارية", color: "yellow", meaning: "الشحن ما يوصل للبطارية، والأقرب الدينمو أو سيره.", action: "احجز فحص", service_slug: "alternator-starter", sort: 1 },
  { id: "engine", name: "المكينة", color: "yellow", meaning: "كمبيوتر السيارة سجّل عطل في المكينة أو حساساتها. وإذا صارت ترمش هدّي ووقّف.", action: "احجز فحص", service_slug: "electrical-check", sort: 2 },
  { id: "temperature", name: "الحرارة", color: "red", meaning: "حرارة المكينة ارتفعت فوق الطبيعي.", action: "وقّف واطلب سطحة", service_slug: null, sort: 3 },
  { id: "oil", name: "الزيت", color: "red", meaning: "ضغط الزيت نازل، والمشي كذا يضر المكينة.", action: "وقّف واطلب سطحة", service_slug: null, sort: 4 },
  { id: "brakes", name: "الفرامل", color: "red", meaning: "في خلل بالفرامل أو زيتها ناقص. تأكد أول إن الجلنط نازل.", action: "وقّف واطلب سطحة", service_slug: null, sort: 5 },
  { id: "abs", name: "ABS", color: "yellow", meaning: "نظام منع انغلاق الفرامل متعطل، والفرامل العادية تشتغل.", action: "احجز فحص", service_slug: "electrical-check", sort: 6 },
  { id: "airbag", name: "الوسادة الهوائية", color: "yellow", meaning: "في خلل بنظام الوسائد الهوائية، وممكن ما تشتغل وقت الحاجة.", action: "احجز فحص", service_slug: "electrical-check", sort: 7 },
  { id: "tyre-pressure", name: "ضغط الكفرات", color: "yellow", meaning: "ضغط كفر أو أكثر ناقص. عبّه أول، وإذا رجعت اللمبة فالأقرب الحساس.", action: "احجز فحص", service_slug: "electrical-check", sort: 8 },
];
