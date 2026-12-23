/**
 * قوالب الرسائل التي أضافها قسم الطلبات (برومت v3.0، الملحق ب 11): «بانتظار بيانات منك»، و«انتهت مهلة
 * الدفع»، و«لم تتوفر»، و«في نقطة الاستلام» بآخر يوم، و«وصلت مكتب نقل المدن»، و«قرار الإرجاع». الصفوف نفسها
 * في ترحيل supabase/migrations/20261216120100_admin_orders.sql (اختبار admin-orders.test.ts يطابقهما)،
 * فيعدّلها المحتوى من اللوحة، وتبقى الرسالة متاحة بنصها الأول إن حُذف قالبها من القاعدة.
 * نصوص تشغيلية قصيرة بمتغيرات القوالب الحالية ({name} {service} {date} {time} {amount} {paymentType})،
 * لا نصوص سياسات. دوال صافية وثوابت: آمنة لمكوّنات العميل.
 */

import {
  FIXED_PAYMENT_LINE,
  MESSAGE_TEMPLATES,
  type MessageKey,
} from "@/data/messages";

export interface OrderTemplateRow {
  key: string;
  name: string;
  body: string;
  sort: number;
}

/** السطر الثابت في رسائل الدفع والشحن (الملحق ب 11) — التعريف في src/data/messages.ts */
export { FIXED_PAYMENT_LINE };

/** الصفوف الستة الأخيرة من قوالب الرسائل بترتيبها (sort 4 إلى 9): التعريف الوحيد في src/data/messages.ts */
const ORDER_KEYS: readonly MessageKey[] = [
  "awaiting_data",
  "payment_expired",
  "item_unavailable",
  "at_pickup_point",
  "at_freight_office",
  "return_decision",
];

export const ORDER_TEMPLATE_ROWS: readonly OrderTemplateRow[] =
  MESSAGE_TEMPLATES.filter((t) => ORDER_KEYS.includes(t.key)).map((t) => ({
    key: t.key,
    name: t.name,
    body: t.body,
    sort: MESSAGE_TEMPLATES.indexOf(t) + 1,
  }));

/** مفاتيح القوالب التي يرسلها قسم الطلبات من صفحة الطلب */
export type OrderMessageKey =
  | "approved_online"
  | "approved_cash"
  | "ready_for_pickup"
  | "awaiting_data"
  | "payment_expired"
  | "item_unavailable";

export const ORDER_MESSAGE_NAMES: Readonly<Record<OrderMessageKey, string>> = {
  approved_online: "رسالة الاعتماد ورابط الدفع",
  approved_cash: "رسالة الاعتماد (كاش في المركز)",
  ready_for_pickup: "جاهز للاستلام",
  awaiting_data: "بانتظار بيانات منك",
  payment_expired: "انتهت مهلة الدفع",
  item_unavailable: "لم تتوفر",
};
