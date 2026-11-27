/**
 * جداول متجر المفاتيح /keys: الباقة الواحدة، ونوعا المفتاح، وطريقتا الاستلام.
 * السعر بالهللة. سعر «توصيل فقط» ومدة توصيله غير محددين بعد (null): يتأكدان في رسالة التأكيد.
 */

export interface KeyPackageRow {
  slug: string;
  name: string;
  /** بالهللة — 70000 = 700 ر.س */
  price: number;
  /** سطر النوع تحت الباقة */
  type_line: string;
  published: boolean;
}

export interface KeyTypeRow {
  key: "smart" | "remote";
  name: string;
  /** المصطلح الآخر الذي يعرفه العميل */
  also: string;
}

export interface KeyFulfillmentRow {
  key: "center" | "delivery";
  name: string;
  hint: string;
  /** true = سعرها سعر الباقة (ويتبع تعديل اللوحة) */
  uses_package_price: boolean;
  /** بالهللة، أو null = يتأكد في رسالة التأكيد */
  price: number | null;
  /** أيام التوصيل، أو null = تتأكد في رسالة التأكيد */
  duration_days: number | null;
}

export const KEY_PACKAGE: KeyPackageRow = {
  slug: "two-keys-programming",
  name: "مفتاحين مع البرمجة",
  price: 70000,
  type_line: "النوع حسب سيارتك: بصمة أو عادي",
  published: true,
};

export const KEY_TYPES: readonly KeyTypeRow[] = [
  { key: "smart", name: "بصمة", also: "مفتاح ذكي" },
  { key: "remote", name: "عادي", also: "مفتاح بريموت" },
];

export const KEY_FULFILLMENT: readonly KeyFulfillmentRow[] = [
  {
    key: "center",
    name: "تركيب وبرمجة في المركز",
    hint: "تجيب سيارتك المركز، ونبرمج المفتاحين عليها وتستلمها جاهزة",
    uses_package_price: true,
    price: null,
    duration_days: null,
  },
  {
    key: "delivery",
    name: "توصيل فقط بدون برمجة",
    hint: "نوصل لك المفتاحين بدون برمجة",
    uses_package_price: false,
    price: null, // TODO_OWNER
    duration_days: null, // TODO_OWNER
  },
];
