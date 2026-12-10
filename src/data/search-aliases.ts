/**
 * جدول search_aliases — كلمات بحث لا تنتهي بقطعة (برومت v2.1، القسم 7): كلمة يقولها السوق لقسم
 * من المتجر، أو لشيء مكانه متجر المفاتيح أو الحجز لا رف القطع. الجدول للبحث فقط: العمود `term` لا
 * يُعرض في أي مكان، والذي يظهر للعميل اسم الوجهة (`label`) أو اسم القسم من جدوله.
 *
 * `hidden` لكلمة لا تُكتب في الواجهة أبداً (قرار المالك 5 في البرومت): لا في نتيجة ولا اقتراح ولا
 * نص، ولا يردّدها الموقع. لذلك الجدول خارج جداول العرض، ولا تُضاف كلمته المخفية مرادفاً لقطعة.
 */
import type { PartCategoryKey } from "./part-categories";
import type { PartSystemKey } from "./part-systems";

export type SearchAliasTargetKind = "system" | "category" | "link";

export interface SearchAliasRow {
  /** الكلمة أو العبارة كما يكتبها العميل — تُطابَق بعد توحيد الكتابة («ال»، الهمزات، ة/ه) */
  term: string;
  target_kind: SearchAliasTargetKind;
  /** مفتاح النظام، أو مفتاح الفئة، أو رابط الوجهة */
  target: PartSystemKey | PartCategoryKey | `/${string}`;
  /** اسم الوجهة كما يظهر في النتيجة — للروابط فقط، والأقسام اسمها من جدولها */
  label: string | null;
  /** سطر صغير بجانب اسم الوجهة، أو null */
  hint: string | null;
  /** كلمة لا تظهر مكتوبة في الواجهة ولا يردّدها الموقع */
  hidden: boolean;
  sort: number;
}

export const SEARCH_ALIASES: readonly SearchAliasRow[] = [
  // الكلمة القديمة لعضلات السيارة: مرادف بحث مخفي يوصل لنظامها (تشمل كتابتها بـ«ال» وبالهاء)
  { term: "عفشة", target_kind: "system", target: "chassis", label: null, hint: null, hidden: true, sort: 1 },

  // المفاتيح تُطلب من متجرها: طقم مع البرمجة، لا قطعة من الرف
  { term: "مفتاح", target_kind: "link", target: "/keys", label: "متجر المفاتيح", hint: "طقم مفاتيح مع البرمجة في المركز", hidden: false, sort: 2 },
  { term: "مفاتيح", target_kind: "link", target: "/keys", label: "متجر المفاتيح", hint: "طقم مفاتيح مع البرمجة في المركز", hidden: false, sort: 3 },
  { term: "ريموت", target_kind: "link", target: "/keys", label: "متجر المفاتيح", hint: "طقم مفاتيح مع البرمجة في المركز", hidden: false, sort: 4 },
  { term: "بصمة", target_kind: "link", target: "/keys", label: "متجر المفاتيح", hint: "طقم مفاتيح مع البرمجة في المركز", hidden: false, sort: 5 },

  // وزن الأذرعة خدمة تُحجز — اسم الوجهة اسم الخدمة في src/data/services.ts
  { term: "وزن اذرعة", target_kind: "link", target: "/booking?service=alignment", label: "ميزان أذرعة بالكمبيوتر", hint: null, hidden: false, sort: 6 },
  { term: "ميزان اذرعة", target_kind: "link", target: "/booking?service=alignment", label: "ميزان أذرعة بالكمبيوتر", hint: null, hidden: false, sort: 7 },

  // الكمبيوتر فحص لا قطعة، والضفيرة عطلها يُفحص ولا تُشترى جاهزة
  { term: "كمبيوتر", target_kind: "link", target: "/booking?service=electrical-check", label: "فحص كهرباء وكمبيوتر", hint: null, hidden: false, sort: 8 },
  { term: "ضفيرة", target_kind: "link", target: "/booking?service=electrical-check", label: "فحص كهرباء وكمبيوتر", hint: "لأعطال الضفيرة", hidden: false, sort: 9 },
  { term: "ضفاير", target_kind: "link", target: "/booking?service=electrical-check", label: "فحص كهرباء وكمبيوتر", hint: "لأعطال الضفيرة", hidden: false, sort: 10 },
];
