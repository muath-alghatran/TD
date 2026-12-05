/**
 * جدول part_offers — عرض كل قطعة منشورة بكل جودة (برومت v2.0، القسم 4). السعر ومدة الضمان
 * يعبّيهما المالك من لوحة التحكم، فهما null الآن: صفحة القطعة تكتب «السعر بعد التأكيد»، ومدة
 * الضمان من جدول warranty_rules أو سطره البديل. التوفر true لأن كل القطع المنشورة نوفرها بالطلب
 * (القرار 4)، وتأكيده لسيارة العميل يوصله مع السعر على واتساب.
 */
import { GRADES, type GradeKey } from "./grades";
import { PART_TYPES } from "./part-types";

export interface PartOfferRow {
  part_key: string;
  grade: GradeKey;
  /** بالهللة — null = «السعر بعد التأكيد» */
  price: number | null;
  /** null = من warranty_rules، وإن لم تُحدَّد فسطر «مدة الضمان تتحدد مع تأكيد السعر» */
  warranty_months: number | null;
  /** true = نوفرها بالطلب · false = غير متوفرة حالياً · null = يتأكد مع السعر */
  available: boolean | null;
}

export const PART_OFFERS: readonly PartOfferRow[] = PART_TYPES.filter((t) => t.published).flatMap((t) =>
  GRADES.map((g) => ({ part_key: t.key, grade: g.key, price: null, warranty_months: null, available: true })),
);

/** نص التوفر في صفحة القطعة لكل حالة */
export const AVAILABILITY_LINES = {
  yes: "متوفرة بالطلب",
  no: "غير متوفرة حالياً",
  unknown: "التوفر بعد التأكيد",
} as const;
