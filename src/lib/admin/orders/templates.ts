/**
 * قوالب الرسائل التي أضافها قسم الطلبات (برومت v3.0، الملحق ب 11): «بانتظار بيانات منك»، و«انتهت مهلة
 * الدفع»، و«لم تتوفر»، و«في نقطة الاستلام» بآخر يوم، و«وصلت مكتب نقل المدن»، و«قرار الإرجاع». الصفوف نفسها
 * في ترحيل supabase/migrations/20261216120100_admin_orders.sql (اختبار admin-orders.test.ts يطابقهما)،
 * فيعدّلها المحتوى من اللوحة، وتبقى الرسالة متاحة بنصها الأول إن حُذف قالبها من القاعدة.
 * نصوص تشغيلية قصيرة بمتغيرات القوالب الحالية ({name} {service} {date} {time} {amount} {paymentType})،
 * لا نصوص سياسات. دوال صافية وثوابت: آمنة لمكوّنات العميل.
 */

export interface OrderTemplateRow {
  key: string;
  name: string;
  body: string;
  sort: number;
}

/** السطر الثابت في رسائل الدفع والشحن (الملحق ب 11) */
export const FIXED_PAYMENT_LINE = "روابط الدفع ما تجيك إلا من رقمنا، وما نطلب منك أي مبلغ عند التسليم.";

const HELLO = "هلا {name}، معك مركز ترست درايف.";

export const ORDER_TEMPLATE_ROWS: readonly OrderTemplateRow[] = [
  {
    key: "awaiting_data",
    name: "بانتظار بيانات منك",
    body: [HELLO, "طلبك {service} ينقصه بيانات منك قبل ما نعتمده.", "كمّلها من «طلباتي» في الموقع، وبعدها نكمل طلبك على طول."].join("\n"),
    sort: 4,
  },
  {
    key: "payment_expired",
    name: "انتهت مهلة الدفع",
    body: [
      HELLO,
      "انتهت مهلة الدفع لطلبك {service}.",
      "إذا تبغى تكمل الطلب رد علينا هنا، ونتأكد لك من التوفر ونرسل رابطاً جديداً.",
    ].join("\n"),
    sort: 5,
  },
  {
    key: "item_unavailable",
    name: "لم تتوفر",
    body: [
      HELLO,
      "في طلبك {service} بند ما توفر وحذفناه من الطلب.",
      "المبلغ بعد الحذف: {amount} ر.س.",
      "تقدر تكمل بالباقي، أو تلغي الطلب من «طلباتي» في الموقع.",
    ].join("\n"),
    sort: 6,
  },
  {
    key: "at_pickup_point",
    name: "في نقطة الاستلام",
    body: [HELLO, "شحنة طلبك {service} وصلت نقطة الاستلام.", "آخر يوم للاستلام: {date}.", "صوّر الكرتون قبل ما تفتحه.", FIXED_PAYMENT_LINE].join("\n"),
    sort: 7,
  },
  {
    key: "at_freight_office",
    name: "وصلت مكتب نقل المدن",
    body: [HELLO, "شحنة طلبك {service} وصلت مكتب نقل المدن، واستلامها من المكتب.", "صوّر الكرتون قبل ما تفتحه.", FIXED_PAYMENT_LINE].join("\n"),
    sort: 8,
  },
  {
    key: "return_decision",
    name: "قرار الإرجاع",
    body: [HELLO, "راجعنا طلب الإرجاع لطلبك {service}.", "القرار وتفاصيله في «طلباتي» في الموقع، وإذا عندك سؤال رد علينا هنا."].join("\n"),
    sort: 9,
  },
];

/** مفاتيح القوالب التي يرسلها قسم الطلبات من صفحة الطلب */
export type OrderMessageKey = "approved_online" | "approved_cash" | "ready_for_pickup" | "awaiting_data" | "payment_expired" | "item_unavailable";

export const ORDER_MESSAGE_NAMES: Readonly<Record<OrderMessageKey, string>> = {
  approved_online: "رسالة الاعتماد ورابط الدفع",
  approved_cash: "رسالة الاعتماد (كاش في المركز)",
  ready_for_pickup: "جاهز للاستلام",
  awaiting_data: "بانتظار بيانات منك",
  payment_expired: "انتهت مهلة الدفع",
  item_unavailable: "لم تتوفر",
};
