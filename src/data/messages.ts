/**
 * جدول message_templates — نصوص رسائل واتساب التي يرسلها المشرف من لوحة التحكم بضغطة
 * (رابط wa.me برقم العميل والرسالة جاهزة؛ بلا إرسال آلي).
 * المتغيرات: {name} {service} {date} {time} {amount} {paymentType}
 */

export type MessageKey =
  | "approved_online"
  | "approved_cash"
  | "ready_for_pickup"
  | "awaiting_data"
  | "payment_expired"
  | "item_unavailable"
  | "at_pickup_point"
  | "at_freight_office"
  | "return_decision"
  | "reschedule";

export interface MessageTemplateRow {
  key: MessageKey;
  name: string;
  body: string;
}

export const MESSAGE_VARIABLES = [
  "name",
  "service",
  "date",
  "time",
  "amount",
  "paymentType",
] as const;
export type MessageVariable = (typeof MESSAGE_VARIABLES)[number];

/** السطر الثابت في رسائل الدفع والشحن (الملحق ب 11) */
export const FIXED_PAYMENT_LINE =
  "روابط الدفع ما تجيك إلا من رقمنا، وما نطلب منك أي مبلغ عند التسليم.";

const HELLO = "هلا {name}، معك مركز ترست درايف.";

export const MESSAGE_TEMPLATES: readonly MessageTemplateRow[] = [
  {
    key: "approved_online",
    name: "اعتماد مع رابط دفع (كامل أو عربون)",
    body: [
      "هلا {name}، معك مركز ترست درايف.",
      "اعتمدنا طلبك: {service}.",
      "الموعد: {date} الساعة {time}.",
      "المبلغ: {amount} ر.س ({paymentType}).",
      "رابط الدفع نرسله لك هنا في نفس المحادثة.",
      "تقدر تتابع طلبك من «طلباتي» في الموقع.",
    ].join("\n"),
  },
  {
    key: "approved_cash",
    name: "اعتماد مع دفع كاش في المركز",
    body: [
      "هلا {name}، معك مركز ترست درايف.",
      "اعتمدنا طلبك: {service}.",
      "الموعد: {date} الساعة {time}.",
      "المبلغ: {amount} ر.س ({paymentType}).",
      "تقدر تتابع طلبك من «طلباتي» في الموقع.",
    ].join("\n"),
  },
  {
    key: "ready_for_pickup",
    name: "جاهز للاستلام",
    body: [
      "هلا {name}، معك مركز ترست درايف.",
      "طلبك جاهز للاستلام: {service}.",
      "ننتظرك في المركز.",
    ].join("\n"),
  },
  {
    key: "awaiting_data",
    name: "بانتظار بيانات منك",
    body: [
      HELLO,
      "طلبك {service} ينقصه بيانات منك قبل ما نعتمده.",
      "كمّلها من «طلباتي» في الموقع، وبعدها نكمل طلبك على طول.",
    ].join("\n"),
  },
  {
    key: "payment_expired",
    name: "انتهت مهلة الدفع",
    body: [
      HELLO,
      "انتهت مهلة الدفع لطلبك {service}.",
      "إذا تبغى تكمل الطلب رد علينا هنا، ونتأكد لك من التوفر ونرسل رابطاً جديداً.",
    ].join("\n"),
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
  },
  {
    key: "at_pickup_point",
    name: "في نقطة الاستلام",
    body: [
      HELLO,
      "شحنة طلبك {service} وصلت نقطة الاستلام.",
      "آخر يوم للاستلام: {date}.",
      "صوّر الكرتون قبل ما تفتحه.",
      FIXED_PAYMENT_LINE,
    ].join("\n"),
  },
  {
    key: "at_freight_office",
    name: "وصلت مكتب نقل المدن",
    body: [
      HELLO,
      "شحنة طلبك {service} وصلت مكتب نقل المدن، واستلامها من المكتب.",
      "صوّر الكرتون قبل ما تفتحه.",
      FIXED_PAYMENT_LINE,
    ].join("\n"),
  },
  {
    key: "return_decision",
    name: "قرار الإرجاع",
    body: [
      HELLO,
      "راجعنا طلب الإرجاع لطلبك {service}.",
      "القرار وتفاصيله في «طلباتي» في الموقع، وإذا عندك سؤال رد علينا هنا.",
    ].join("\n"),
  },
  {
    key: "reschedule",
    name: "تأجيل الموعد",
    body: [
      HELLO,
      "تغيّر موعد طلبك: {service}.",
      "الموعد الجديد: {date} الساعة {time}.",
      "إذا ما يناسبك رد علينا هنا ونرتب لك موعداً ثانياً.",
    ].join("\n"),
  },
];

/** أسماء نوع الدفع كما تظهر في الرسالة ({paymentType}) */
export const PAYMENT_TYPE_LABELS = {
  full: "المبلغ كامل",
  deposit: "عربون",
  cash: "كاش في المركز",
} as const;
