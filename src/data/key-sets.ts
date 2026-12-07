/**
 * جدول key_sets — أطقم المفاتيح لكل جيل (برومت v2.0، القسمان 4 و6). الطقم مفتاحان دائماً،
 * وكله مع البرمجة في المركز. البذرة: لكل جيل طقمان عامان (بصمة وعادي) بلا صور ولا أسعار ولا مدد
 * ضمان، والمالك يحذف غير المناسب لكل جيل ويعبّي الباقي من لوحة التحكم.
 */
import { VEHICLE_GENERATIONS } from "./vehicle-generations";

export type KeySetType = "smart" | "remote";

export interface KeySetRow {
  id: string;
  /** من src/data/vehicle-generations.ts */
  generation_id: string;
  key_type: KeySetType;
  name: string;
  /** صورة الطقم الحقيقية — null = رسم توضيحي لنوع المفتاح وعليه «صورة توضيحية» */
  image_url: string | null;
  /** بالهللة — null = «السعر بعد التأكيد» */
  price: number | null;
  warranty_months: number | null;
  published: boolean;
}

/** اسم الطقم حسب نوعه — الكلمة في كل الواجهة «طقم مفاتيح» */
export const KEY_SET_NAMES: Readonly<Record<KeySetType, string>> = {
  smart: "طقم مفاتيح بصمة",
  remote: "طقم مفاتيح عادي",
};

/** السطر الثابت في كل بطاقة طقم */
export const KEY_SET_LINE = "مفتاحان مع البرمجة";

/** الاستلام واحد: برمجة في المركز */
export const KEY_SET_FULFILLMENT = "برمجة في المركز";

/** بطاقة الجيل بلا أطقم، وخيار من لا يعرف نوع مفتاحه */
export const KEY_SET_UNKNOWN = {
  /** service_key للطلب حين لا يُحدَّد طقم */
  key: "key-set-unknown",
  /** اسم الطلب في «طلباتي» واللوحة */
  label: "طقم مفاتيح",
  title: "نحدد طقم سيارتك ونأكده لك",
  option: "ما أعرف، حددوه لي",
  hint: "نحدده من سيارتك ونأكده لك",
  /** نوع الطقم في تفاصيل الطلب حين لا أطقم مسجلة لجيل السيارة */
  pending: "نحدده ونأكده لك",
} as const;

/** المصطلح الآخر الذي يعرفه العميل لكل نوع */
export const KEY_SET_ALSO: Readonly<Record<KeySetType, string>> = {
  smart: "مفتاح ذكي",
  remote: "مفتاح بريموت",
};

export const KEY_SETS: readonly KeySetRow[] = VEHICLE_GENERATIONS.flatMap((g) =>
  (["smart", "remote"] as const).map((type) => ({
    id: `${g.id}-${type}`,
    generation_id: g.id,
    key_type: type,
    name: KEY_SET_NAMES[type],
    image_url: null,
    price: null,
    warranty_months: null,
    published: true,
  })),
);
