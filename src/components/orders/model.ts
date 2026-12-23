/**
 * نموذج «طلباتي» (برومت v3.0 §4.1 و§4.5): الأنواع التي تعبر من الخادم إلى المتصفح، ونصوص المراحل
 * والمحطات والأزرار بحسب المرحلة وطريقة الاستلام. دوال صافية بلا قاعدة ولا React، فيستوردها الخادم
 * والمتصفح والاختبار. الأوقات ISO، والمبالغ بالهللة، والأرقام لاتينية.
 */
import type { PaymentStatus, RequestStage } from "@/lib/domain/types";
import type { RequestsRow, ShipmentsRow } from "@/lib/db/types";
import { returnWindow, quickDamageWindow } from "@/lib/domain/deadlines";
import { SHIPMENT_STATUS_LABELS, type ShipmentStatus } from "@/lib/domain/transitions";

export type OrderKind = RequestsRow["kind"];
export type OrderFulfillment = RequestsRow["fulfillment"];

/** صف في قائمة «طلباتي» */
export interface OrderSummary {
  id: string;
  code: string;
  kind: OrderKind;
  stage: RequestStage;
  payment_status: PaymentStatus;
  fulfillment: OrderFulfillment;
  service_label: string;
  vehicle_label: string;
  problem_text: string | null;
  services: { service_slug: string | null; label: string; sort: number }[];
  submitted_at: string;
  paused_ms: number;
  awaiting_since: string | null;
  slot_date: string | null;
  slot_time: string | null;
  approved_date: string | null;
  approved_time: string | null;
  total: number | null;
  amount: number | null;
  cancel_reason: string | null;
  delivered_at: string | null;
  updated_at: string;
  /** نص موعد الرد أو مهلة الدفع كما يُعرض (محسوب بالدوام في الخادم) */
  deadline_text: string | null;
  /** المرحلة الحالية تحتاج من العميل إجراء (أكمل بياناتك، أو الدفع) */
  needs_you: boolean;
  /** محطة الشحنة الحالية إن وُجدت شحنة */
  shipment_status: ShipmentStatus | null;
}

export interface OrderLineView {
  id: string;
  label: string;
  item_type: string;
  grade_name: string | null;
  quantity: number;
  unit_price: number | null;
  warranty_months: number | null;
  status: "active" | "unavailable" | "removed";
}

export interface OrderShipmentView {
  id: string;
  status: ShipmentStatus;
  carrier_name: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  expected_at: string | null;
  delivered_at: string | null;
  cartons: number;
}

export interface OrderEventView {
  type: string;
  to_stage: string | null;
  at: string;
}

export interface OrderReturnView {
  id: string;
  type: "withdrawal" | "our_error" | "transit_damage" | "warranty";
  status: "submitted" | "approved" | "rejected" | "received" | "inspected" | "refunded" | "closed";
  receipt_number: string;
  created_at: string;
  /** نص القرار للعميل: سبب الرفض أو الإغلاق، أو ملاحظة الموافقة */
  decision_note: string | null;
  /** المبلغ المسترد بالهللة حين الحالة «تم الاسترداد» */
  refund_amount: number | null;
}

export interface OrderAddressView {
  id: string;
  city_id: string;
  recipient_name: string;
  district: string | null;
  short_address: string | null;
}

/** تفاصيل طلب واحد */
export interface OrderView extends OrderSummary {
  details: { label: string; value: string }[];
  notes: string;
  city_name: string | null;
  city_id: string | null;
  address: OrderAddressView | null;
  origin_name: string | null;
  items_subtotal: number | null;
  shipping_fee: number | null;
  discount_amount: number | null;
  payment_type: RequestsRow["payment_type"];
  payment_confirmation: RequestsRow["payment_confirmation"];
  payment_link_sent_at: string | null;
  paid_at: string | null;
  cancelled_at: string | null;
  awaiting_fields: string[] | null;
  has_vin: boolean;
  needs_attention: string | null;
  promise_days_min: number | null;
  promise_days_max: number | null;
  lines: OrderLineView[];
  shipments: OrderShipmentView[];
  events: OrderEventView[];
  /** عدد الكراتين المتوقع والمستلم في آخر تحقق وصول */
  arrival: { cartons_expected: number; cartons_received: number; ok: boolean; at: string } | null;
  returns: OrderReturnView[];
  invoice: { token: string; number: number; is_trial: boolean; type: "simplified_tax" | "sales" } | null;
  review: { token: string; used: boolean } | null;
  document: { token: string; number: string } | null;
  /** عناوين العميل في مدينة الطلب لزر «صحّح العنوان» */
  addresses: OrderAddressView[];
  /** إعدادات الإرجاع (من الإعدادات العامة) */
  return_days: number;
  damage_report_hours: number;
  /** لحظة بناء العرض: منها تُقرأ نافذة الإرجاع بلا اختلاف بين الخادم والمتصفح */
  now: string;
}

/* ───────────── النصوص ───────────── */

export const KIND_LABEL: Record<OrderKind, string> = {
  booking: "حجز",
  keys: "مفاتيح",
  part: "قطعة",
  tasfiya: "تصفية",
  tow: "سطحة",
};

export const PAYMENT_TYPE_NAME: Record<NonNullable<RequestsRow["payment_type"]>, string> = {
  full: "المبلغ كامل",
  deposit: "عربون",
  cash: "كاش في المركز",
};

/** الطلب يُسلَّم للعميل بتوصيل (الدفع إلكتروني فقط ولا كاش) */
export function isDelivery(fulfillment: OrderFulfillment): boolean {
  return fulfillment === "ship" || fulfillment === "local";
}

/** طلب قطعة يُشحن أو يُستلم (بلا تركيب عندنا): يُسلَّم بفاتورة وضمان بلا وثيقة صيانة */
export function isPartsOnly(order: Pick<OrderSummary, "kind" | "fulfillment">): boolean {
  return order.kind === "part" && order.fulfillment !== "fit";
}

/** وثيقة الصيانة لما عُمل في المركز فقط: حجز، مفاتيح، تصفية، وقطعة مركبة عندنا. بلا سطحة ولا قطعة مشحونة */
export function hasDocumentKind(order: Pick<OrderSummary, "kind" | "fulfillment">): boolean {
  return order.kind !== "tow" && !isPartsOnly(order);
}

const MISSING_TEXT: Record<string, string> = {
  vin: "رقم الهيكل (17 خانة) أو صورة الاستمارة",
  address: "عنوان التوصيل",
};

export function missingFieldsText(fields: readonly string[] | null): string {
  const names = (fields ?? []).map((f) => MISSING_TEXT[f] ?? f);
  return names.length > 0 ? names.join(" و") : "بيانات الطلب";
}

/** جملة المرحلة الحالية فوق المسار */
export function stageNote(order: Pick<OrderSummary, "kind" | "stage" | "fulfillment" | "cancel_reason">, awaitingFields: readonly string[] | null = null): string {
  const delivery = isDelivery(order.fulfillment);
  switch (order.stage) {
    case "requested":
      return "طلبك عندنا تحت المراجعة. نرد عليك على واتساب بالتأكيد والمبلغ، كامل أو عربون، ورابط الدفع.";
    case "awaiting_data":
      return `ناقصنا منك ${missingFieldsText(awaitingFields)}. أكمل بياناتك ونكمل طلبك، وعدّاد الرد يتوقف لين تكمل.`;
    case "confirmed":
      return delivery
        ? "اعتمدنا طلبك. رابط الدفع يوصلك على واتساب، والدفع إلكتروني لطلب التوصيل."
        : "اعتمدنا طلبك. رابط الدفع يوصلك على واتساب، أو تدفع كاش في المركز.";
    case "paid":
      return "وصلنا الدفع، ونجهّز طلبك.";
    case "prep":
      return order.fulfillment === "ship" || order.fulfillment === "local" ? "نجهّز طلبك ونغلّفه للشحن." : "نجهّز القطع والموعد.";
    case "install":
      return "سيارتك عند الفني الحين.";
    case "ready":
      return "طلبك جاهز للاستلام من المركز.";
    case "shipped":
      return "طلبك مع شركة الشحن، وتقدر تتابعه برقم التتبع.";
    case "delivered":
      if (order.kind === "tow") return "تم التسليم. وصلت سيارتك.";
      if (isPartsOnly(order)) return "تم التسليم. فاتورتك وضمان كل قطعة تحت.";
      return "تم التسليم. وثيقة الصيانة فيها الخدمات المنفذة والقطع المركبة والكشفية والضمان.";
    case "cancelled": {
      const reason = order.cancel_reason;
      return reason && reason !== "customer" ? reason : "أُلغي الطلب";
    }
  }
}

/* ───────────── محطات الطريق ───────────── */

export interface RoadStopView {
  key: string;
  short: string;
  label: string;
  state: "done" | "current" | "next" | "failed";
}

interface RoadSpec {
  key: string;
  short: string;
  label: string;
}

const ROAD_DEFAULT: RoadSpec[] = [
  { key: "requested", short: "الطلب", label: "استلمنا طلبك" },
  { key: "confirmed", short: "التأكيد", label: "الاعتماد والمبلغ على واتساب" },
  { key: "paid", short: "الدفع", label: "الدفع" },
  { key: "prep", short: "التجهيز", label: "التجهيز" },
  { key: "install", short: "التركيب", label: "التركيب" },
  { key: "delivered", short: "التسليم", label: "التسليم" },
];

const ROAD_SHIP: RoadSpec[] = [
  { key: "requested", short: "الطلب", label: "استلمنا طلبك" },
  { key: "confirmed", short: "التأكيد", label: "الاعتماد والمبلغ على واتساب" },
  { key: "paid", short: "الدفع", label: "الدفع" },
  { key: "prep", short: "التجهيز", label: "التجهيز والتغليف" },
  { key: "shipped", short: "الشحن", label: "مع شركة الشحن" },
  { key: "delivered", short: "التسليم", label: "التسليم" },
];

const ROAD_PICKUP: RoadSpec[] = [
  { key: "requested", short: "الطلب", label: "استلمنا طلبك" },
  { key: "confirmed", short: "التأكيد", label: "الاعتماد والمبلغ على واتساب" },
  { key: "paid", short: "الدفع", label: "الدفع" },
  { key: "prep", short: "التجهيز", label: "التجهيز" },
  { key: "delivered", short: "الاستلام", label: "الاستلام من المركز" },
];

function roadFor(order: Pick<OrderSummary, "kind" | "fulfillment">): RoadSpec[] {
  if (order.kind === "part" && isDelivery(order.fulfillment)) return ROAD_SHIP;
  if (order.kind === "part" && order.fulfillment === "pickup") return ROAD_PICKUP;
  return ROAD_DEFAULT;
}

/** موضع المرحلة على الطريق: بانتظار البيانات عند محطة الطلب، وجاهز للاستلام عند التسليم */
function roadIndex(road: RoadSpec[], stage: Exclude<RequestStage, "cancelled">): number {
  if (stage === "awaiting_data") return 0;
  if (stage === "ready") return road.length - 1;
  const at = road.findIndex((s) => s.key === stage);
  if (at >= 0) return at;
  // مرحلة ليست على هذا الطريق (التركيب على طريق الشحن مثلاً): أقرب محطة قبلها
  return stage === "install" ? road.findIndex((s) => s.key === "prep") : 0;
}

/** المحطة التي بلغها الطلب قبل الإلغاء، من أحداث المراحل */
function reachedBeforeCancel(events: readonly OrderEventView[]): Exclude<RequestStage, "cancelled"> {
  const last = [...events].reverse().find((e) => e.type === "stage" && e.to_stage && e.to_stage !== "cancelled");
  return (last?.to_stage as Exclude<RequestStage, "cancelled"> | undefined) ?? "requested";
}

export interface RoadProgress {
  stages: RoadStopView[];
  currentIndex: number;
  delivered: boolean;
  cancelled: boolean;
}

export function roadProgress(order: Pick<OrderSummary, "kind" | "fulfillment" | "stage">, events: readonly OrderEventView[] = []): RoadProgress {
  const road = roadFor(order);
  const label = (stage: RequestStage) => CUSTOMER_STAGE_TEXT[stage];
  if (order.stage === "cancelled") {
    const at = roadIndex(road, reachedBeforeCancel(events));
    return {
      stages: road.map((s, i) => ({ ...s, state: i < at ? "done" : i === at ? "failed" : "next" })),
      currentIndex: at,
      delivered: false,
      cancelled: true,
    };
  }
  if (order.stage === "delivered") {
    return { stages: road.map((s) => ({ ...s, state: "done" })), currentIndex: road.length - 1, delivered: true, cancelled: false };
  }
  const current = roadIndex(road, order.stage);
  return {
    stages: road.map((s, i) => ({ ...s, label: i === current ? label(order.stage) : s.label, state: i < current ? "done" : i === current ? "current" : "next" })),
    currentIndex: current,
    delivered: false,
    cancelled: false,
  };
}

/** أسماء المراحل كما يراها العميل (تطابق CUSTOMER_STAGE_LABELS في src/lib/domain، مكررة هنا لخفة الحزمة) */
export const CUSTOMER_STAGE_TEXT: Record<RequestStage, string> = {
  requested: "تحت المراجعة",
  awaiting_data: "بانتظار بيانات منك",
  confirmed: "معتمد",
  paid: "مدفوع",
  prep: "قيد التجهيز",
  install: "قيد التركيب",
  ready: "جاهز للاستلام",
  shipped: "مع شركة الشحن",
  delivered: "تم التسليم",
  cancelled: "ملغي",
};

export function isActiveStage(stage: RequestStage): boolean {
  return stage !== "delivered" && stage !== "cancelled";
}

export const PAYMENT_TEXT: Record<PaymentStatus, string> = {
  unpaid: "غير مدفوع",
  paid: "مدفوع",
  refunded: "مسترد",
  partially_refunded: "مسترد جزئياً",
  expired: "انتهت مهلة الدفع",
};

/* ───────────── الأزرار حسب المرحلة ───────────── */

/** «ألغِ الطلب» قبل الدفع فقط */
export function canCancelOrder(order: Pick<OrderSummary, "stage" | "payment_status">): boolean {
  return (order.stage === "requested" || order.stage === "awaiting_data" || order.stage === "confirmed") && order.payment_status !== "paid";
}

export function canResumeOrder(order: Pick<OrderSummary, "stage">): boolean {
  return order.stage === "awaiting_data";
}

/** «صحّح العنوان»: طلب توصيل لم يُشحن ولم يُلغَ */
export function canFixAddress(order: Pick<OrderSummary, "stage" | "fulfillment">): boolean {
  return isDelivery(order.fulfillment) && order.stage !== "shipped" && order.stage !== "delivered" && order.stage !== "cancelled";
}

/** «وصلت سليمة؟»: طلب شحن مع الناقل أو مسلَّم، ولم يُسجَّل وصوله بعد */
export function canCheckArrival(order: Pick<OrderSummary, "stage" | "fulfillment">, arrivalDone: boolean): boolean {
  return order.fulfillment === "ship" && (order.stage === "shipped" || order.stage === "delivered") && !arrivalDone;
}

export interface ReturnAvailability {
  /** عدول: خلال مدة الإرجاع من التسليم */
  withdrawal: boolean;
  /** بلاغ التلف السريع (48 ساعة) لطلب الشحن */
  quick_damage: boolean;
  /** يقدر يرفع نموذجاً (إرجاع أو بلاغ أو ضمان) */
  any: boolean;
  closes_at: string | null;
}

export function returnAvailability(order: Pick<OrderView, "stage" | "delivered_at" | "fulfillment" | "return_days" | "damage_report_hours" | "now">): ReturnAvailability {
  if (order.stage !== "delivered" || !order.delivered_at) return { withdrawal: false, quick_damage: false, any: false, closes_at: null };
  const window = returnWindow(order.delivered_at, order.now, order.return_days);
  const damage = order.fulfillment === "ship" ? quickDamageWindow(order.delivered_at, order.now, order.damage_report_hours) : { quick: false };
  return { withdrawal: window.open, quick_damage: damage.quick, any: true, closes_at: window.closes_at.toISOString() };
}

/** حالة طلب الإرجاع كما يقرؤها العميل في «طلباتي» */
export const RETURN_STATUS_LABEL: Record<OrderReturnView["status"], string> = {
  submitted: "وصلنا طلبك، وننتظر القرار",
  approved: "وافقنا على الإرجاع",
  rejected: "ما قُبل الإرجاع",
  received: "وصلتنا القطعة",
  inspected: "فحصنا القطعة",
  refunded: "تم الاسترداد",
  closed: "أُغلق الطلب",
};

export const RETURN_TYPE_LABEL: Record<OrderReturnView["type"], string> = {
  withdrawal: "إرجاع (عدول)",
  our_error: "خطأ من عندنا",
  transit_damage: "تلف في الشحن",
  warranty: "ضمان",
};

export function shipmentStatusText(status: ShipmentStatus): string {
  return SHIPMENT_STATUS_LABELS[status];
}

export function toShipmentStatus(row: Pick<ShipmentsRow, "status">): ShipmentStatus {
  return row.status;
}
