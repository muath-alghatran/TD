/**
 * مفردات المجال المشتركة بين الموقع واللوحة وطبقة البيانات (خطة v3.0، القسمان 2 و6).
 * القيم بأسماء أعمدة القاعدة حرفياً، والمبالغ بالهللة أعداداً صحيحة.
 */

/** لحظة زمنية: Date، أو نص ISO (بلا منطقة زمنية يُقرأ بتوقيت الرياض)، أو ميلي ثانية منذ 1970 */
export type Instant = Date | string | number;

/** نوع الطلب كما في requests.kind */
export type RequestKind = "booking" | "keys" | "part" | "tasfiya" | "tow";

export const REQUEST_KINDS: readonly RequestKind[] = ["booking", "keys", "part", "tasfiya", "tow"];

/** مراحل الطلب (requests.stage) */
export const REQUEST_STAGES = [
  "requested",
  "awaiting_data",
  "confirmed",
  "paid",
  "prep",
  "install",
  "ready",
  "shipped",
  "delivered",
  "cancelled",
] as const;

export type RequestStage = (typeof REQUEST_STAGES)[number];

/** حالة الدفع عمود مستقل عن المرحلة، و«انتهت مهلة الدفع» حالة دفع لا مرحلة (الملحق أ 7.1) */
export type PaymentStatus = "unpaid" | "paid" | "refunded" | "partially_refunded" | "expired";

/** نوع المبلغ الذي يختاره المشرف عند الاعتماد */
export type PaymentType = "full" | "deposit" | "cash";

/** طريقة الاستلام للطلب كله: تركيب في المركز، استلام من المركز، توصيل لمدينة، توصيل داخل حائل */
export type Fulfillment = "fit" | "pickup" | "ship" | "local";

/** حالة بند الطلب (request_items.status) */
export type RequestItemStatus = "active" | "unavailable" | "removed";

/** نوع البند في السلة والطلب (request_items.item_type) */
export type RequestItemType = "part" | "labor" | "key_set" | "tasfiya" | "tow" | "service";
