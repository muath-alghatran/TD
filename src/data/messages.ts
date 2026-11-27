/**
 * جدول message_templates — نصوص رسائل واتساب التي يرسلها المشرف من لوحة التحكم بضغطة
 * (رابط wa.me برقم العميل والرسالة جاهزة؛ بلا إرسال آلي).
 * المتغيرات: {name} {service} {date} {time} {amount} {paymentType}
 */

export type MessageKey = "approved_online" | "approved_cash" | "ready_for_pickup";

export interface MessageTemplateRow {
  key: MessageKey;
  name: string;
  body: string;
}

export const MESSAGE_VARIABLES = ["name", "service", "date", "time", "amount", "paymentType"] as const;
export type MessageVariable = (typeof MESSAGE_VARIABLES)[number];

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
    body: ["هلا {name}، معك مركز ترست درايف.", "طلبك جاهز للاستلام: {service}.", "ننتظرك في المركز."].join("\n"),
  },
];

/** أسماء نوع الدفع كما تظهر في الرسالة ({paymentType}) */
export const PAYMENT_TYPE_LABELS = {
  full: "المبلغ كامل",
  deposit: "عربون",
  cash: "كاش في المركز",
} as const;
