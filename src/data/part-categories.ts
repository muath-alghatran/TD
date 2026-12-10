/**
 * جدول part_categories — فئات القطع، وهي فئات قاموس السوق (src/lib/parts-schema.ts) موزعة على
 * الأنظمة الأربعة: electrical وlights للكهرباء، ac للتكييف، suspension وsteering للميزان وعضلات
 * السيارة، والباقي المنشور للميكانيكا العامة (برومت v2.0، القسم 4).
 *
 * الفئة غير المنشورة ليست في المتجر: البدي كله خارج النطاق، والمرايات والزجاج والكفرات والجنوط
 * حدّية تنتظر قرار المالك، وما بقي منشوراً من فئة القير (كرسي القير وزيته) انتقل لفئتين أقرب له.
 */
import type { PartCategory } from "@/lib/parts-schema";
import type { PartSystemKey } from "./part-systems";

export type PartCategoryKey = PartCategory;

export interface PartCategoryRow {
  key: PartCategoryKey;
  /** null = الفئة خارج المتجر */
  system: PartSystemKey | null;
  name: string;
  published: boolean;
  sort: number;
}

export const PART_CATEGORIES: readonly PartCategoryRow[] = [
  { key: "electrical", system: "electrical", name: "الكهرباء والإشعال", published: true, sort: 1 },
  { key: "lights", system: "electrical", name: "الأنوار", published: true, sort: 2 },
  { key: "ac", system: "ac", name: "المكيف", published: true, sort: 3 },
  { key: "suspension", system: "chassis", name: "عضلات السيارة", published: true, sort: 4 },
  { key: "steering", system: "chassis", name: "الدركسون", published: true, sort: 5 },
  { key: "cooling", system: "mechanics", name: "التبريد والرديتر", published: true, sort: 6 },
  { key: "brakes", system: "mechanics", name: "الفرامل", published: true, sort: 7 },
  { key: "engine", system: "mechanics", name: "كراسي المكينة والقير والسيور", published: true, sort: 8 },
  { key: "fuel", system: "mechanics", name: "الوقود والعادم", published: true, sort: 9 },
  { key: "filters", system: "mechanics", name: "الزيوت والفلاتر", published: true, sort: 10 },

  { key: "transmission", system: null, name: "القير والكلتش", published: false, sort: 11 },
  { key: "body", system: null, name: "البدي والصدامات", published: false, sort: 12 },
  { key: "mirrors", system: null, name: "المرايات والزجاج", published: false, sort: 13 },
  { key: "wheels", system: null, name: "الكفرات والجنوط", published: false, sort: 14 },
];

/**
 * كلمات خارج ما نوفره، فوق أسماء القطع غير المنشورة ومرادفاتها (تُضاف آلياً في
 * src/lib/data/parts.ts): داخل المكينة، داخل القير، البدي، وترصيص الكفرات — ومعها شغل لا نسويه
 * (السمكرة والرش والترهيم). البحث يطابقها كلمةً كاملة بعد توحيد الكتابة، ولا تظهر رسالتها إلا إذا
 * ما طابق البحث قطعة منشورة تطابقاً قوياً.
 */
export const OUT_OF_SCOPE_TERMS: readonly string[] = [
  // داخل المكينة
  "بستم", "بساتم", "شنابر", "سبائك", "سبايك", "بلوف", "جوان", "وجيه", "عمود كرنك", "عمود كامات", "توضيب مكينة", "كرتير", "كارتير", "صوفة",
  // كلمات سوق لما داخل المكينة: «سلندر» راس المكينة، و«رنج» شنابر البستم (وتقال للجنوط كذلك)
  "سلندر", "رنج",
  // داخل القير
  "توضيب قير", "صوفة قير", "قير كامل", "جربكس كامل",
  // الدفرنس: تروس ناقل الحركة، ويُعامل مثل داخل القير
  "دفرنس", "ديفرنس",
  // البدي والسمكرة
  "صدام", "صدامات", "رفرف", "كبوت", "شبك", "باب", "بودي", "بدي", "سمكرة", "رش", "دهان", "بوية", "ترهيم",
  // الترصيص
  "ترصيص", "وزن كفرات", "وزن الكفرات",
  // الحدّية حتى يقررها المالك
  "كلتش", "تيمن", "جنزير", "مراية", "مرايات", "كفر", "كفرات", "تواير", "جنط", "جنوط",
];

export const OUT_OF_SCOPE_MESSAGE = "القطعة هذي خارج اللي نوفره حالياً.";
