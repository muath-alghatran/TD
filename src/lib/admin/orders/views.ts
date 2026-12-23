/**
 * قائمة الطلبات (برومت v3.0 §5.3): شكل صف القائمة، وطوابير العمل التي تُفلتر بها، والعروض الثابتة التي
 * يربط بها قسم «اليوم» عدّاداته بالرابط ‎/admin/orders?view=<مفتاح>‎. دوال صافية يقرؤها الخادم (العدّ)
 * والمتصفح (شرائح الجدول): تعريف واحد لكل طابور.
 *
 * مفاتيح ‎?view=‎ الثابتة (ORDER_VIEW_KEYS) وتعريف كل منها (ORDER_QUEUES):
 *   new                وصل اليوم (بتوقيت الرياض) ولم يُعتمد بعد
 *   awaiting_approval  بانتظار الاعتماد، وكل بنوده مسعّرة
 *   awaiting_pricing   قبل الاعتماد وفيه بند أو رسم شحن ينتظر تسعير القائد
 *   awaiting_payment   معتمد وينتظر الدفع (غير الكاش في المركز)
 *   to_prepare         مدفوع أو كاش معتمد أو قيد التجهيز
 *   with_carrier       مع شركة الشحن
 *   ready              جاهز للاستلام
 */
import type {
  Fulfillment,
  PaymentStatus,
  PaymentType,
  RequestKind,
  RequestStage,
} from "@/lib/domain/types";

/** صف في قائمة الطلبات كما يصل المتصفح (الجوال مخفي جزئياً لمن لا يملك view_full_phone) */
export interface OrderListRow {
  id: string;
  code: string;
  kind: RequestKind;
  stage: RequestStage;
  /** حالة الدفع وقت القراءة: «غير مدفوع» برابط انتهت مهلته = expired */
  payment_status: PaymentStatus;
  payment_type: PaymentType | null;
  customer_id: string;
  customer_name: string;
  /** للعرض: كاملاً بالصلاحية، وإلا «•••••••567» */
  customer_phone: string;
  /** للبحث: الرقم كاملاً بالصلاحية، وإلا آخر 3 أرقام */
  phone_search: string;
  vehicle_label: string;
  service_label: string;
  fulfillment: Fulfillment | null;
  city_name: string | null;
  /** بالهللة، أو null وفيه بند أو رسم «بعد التأكيد» */
  total: number | null;
  submitted_at: string;
  /** أُرسل اليوم بتوقيت الرياض */
  submitted_today: boolean;
  /** الموعد المعتمد، وإلا الذي طلبه العميل */
  slot_date: string | null;
  slot_time: string | null;
  slot_today: boolean;
  /** فيه طلب تسعير مفتوح للقائد (بند بلا سعر أو رسم شحن) */
  awaiting_pricing: boolean;
  needs_attention: string | null;
  /** العدّاد الظاهر: وعد الرد 12 ساعة قبل الاعتماد، ومهلة رابط الدفع بعد «أرسلتها»، وإلا null */
  clock: OrderClock | null;
}

export interface OrderClock {
  kind: "reply" | "payment";
  /** ISO، أو null والعدّاد متوقف */
  due: string | null;
  paused: boolean;
  /** الباقي لحظة الإيقاف */
  frozen_ms: number | null;
}

export type OrderQueueKey =
  | "new"
  | "awaiting_approval"
  | "awaiting_pricing"
  | "awaiting_data"
  | "awaiting_payment"
  | "to_prepare"
  | "install"
  | "ready"
  | "with_carrier"
  | "delivered"
  | "cancelled";

/** ما يكفي من الصف لتصنيفه */
export type QueueFacts = Pick<
  OrderListRow,
  | "stage"
  | "payment_status"
  | "payment_type"
  | "awaiting_pricing"
  | "submitted_today"
>;

export interface OrderQueue {
  key: OrderQueueKey;
  label: string;
  test: (row: QueueFacts) => boolean;
}

const BEFORE_APPROVAL: readonly RequestStage[] = ["requested", "awaiting_data"];

function paidOrCash(row: QueueFacts): boolean {
  return row.payment_status === "paid" || row.payment_type === "cash";
}

/** طوابير العمل بترتيب مسار الطلب — شرائح «المرحلة» في القائمة */
export const ORDER_QUEUES: readonly OrderQueue[] = [
  {
    key: "new",
    label: "جديد اليوم",
    test: (r) => BEFORE_APPROVAL.includes(r.stage) && r.submitted_today,
  },
  {
    key: "awaiting_approval",
    label: "بانتظار الاعتماد",
    test: (r) => r.stage === "requested" && !r.awaiting_pricing,
  },
  {
    key: "awaiting_pricing",
    label: "بانتظار تسعير القائد",
    test: (r) => BEFORE_APPROVAL.includes(r.stage) && r.awaiting_pricing,
  },
  {
    key: "awaiting_data",
    label: "بانتظار بيانات العميل",
    test: (r) => r.stage === "awaiting_data",
  },
  {
    key: "awaiting_payment",
    label: "بانتظار الدفع",
    test: (r) => r.stage === "confirmed" && !paidOrCash(r),
  },
  {
    key: "to_prepare",
    label: "للتجهيز",
    test: (r) =>
      r.stage === "paid" ||
      r.stage === "prep" ||
      (r.stage === "confirmed" && paidOrCash(r)),
  },
  { key: "install", label: "التركيب", test: (r) => r.stage === "install" },
  { key: "ready", label: "جاهز للاستلام", test: (r) => r.stage === "ready" },
  {
    key: "with_carrier",
    label: "مع شركة الشحن",
    test: (r) => r.stage === "shipped",
  },
  {
    key: "delivered",
    label: "تم التسليم",
    test: (r) => r.stage === "delivered",
  },
  { key: "cancelled", label: "ملغي", test: (r) => r.stage === "cancelled" },
];

/** العروض الثابتة التي يربط بها قسم «اليوم» */
export const ORDER_VIEW_KEYS = [
  "new",
  "awaiting_approval",
  "awaiting_pricing",
  "awaiting_payment",
  "to_prepare",
  "with_carrier",
  "ready",
] as const;
export type OrderViewKey = (typeof ORDER_VIEW_KEYS)[number];

export function isOrderViewKey(value: unknown): value is OrderViewKey {
  return (
    typeof value === "string" &&
    (ORDER_VIEW_KEYS as readonly string[]).includes(value)
  );
}

export function queueByKey(key: OrderQueueKey): OrderQueue {
  const queue = ORDER_QUEUES.find((q) => q.key === key);
  if (!queue) throw new Error(`طابور غير معروف: ${key}`);
  return queue;
}

/** عدد كل عرض ثابت — لعدّادات «اليوم» من الصفوف نفسها */
export function countViews(
  rows: readonly QueueFacts[],
): Record<OrderViewKey, number> {
  const counts = Object.fromEntries(
    ORDER_VIEW_KEYS.map((k) => [k, 0]),
  ) as Record<OrderViewKey, number>;
  for (const key of ORDER_VIEW_KEYS) {
    const test = queueByKey(key).test;
    for (const row of rows) if (test(row)) counts[key]++;
  }
  return counts;
}

/** مجموعة فلتر المرحلة في DataTable */
export const STAGE_FILTER_GROUP = "stage";

/** حالة الجدول كما يحفظها DataTable (src/components/admin/kit/table-state.ts) */
export interface ViewTableState {
  filters: Readonly<Record<string, string>>;
  q: string;
  sort: { key: string; dir: "asc" | "desc" } | null;
}

/** ‎?view=<مفتاح>‎ ← حالة الجدول: شريحة المرحلة وحدها. المفتاح المجهول يعطي القائمة كلها */
export function viewToState(view: string | null | undefined): ViewTableState {
  return isOrderViewKey(view)
    ? { filters: { [STAGE_FILTER_GROUP]: view }, q: "", sort: null }
    : { filters: {}, q: "", sort: null };
}

/** حالة الجدول ← مفتاح العرض الثابت إن كانت شريحته وحدها بلا بحث، وإلا null (فيُحذف ‎?view=‎ من الرابط) */
export function stateToView(
  state: Pick<ViewTableState, "filters" | "q">,
): OrderViewKey | null {
  const keys = Object.keys(state.filters);
  if (
    keys.length !== 1 ||
    keys[0] !== STAGE_FILTER_GROUP ||
    state.q.trim() !== ""
  )
    return null;
  const chip = state.filters[STAGE_FILTER_GROUP];
  return isOrderViewKey(chip) ? chip : null;
}

/** مسار القائمة بعرض ثابت داخل اللوحة: «/orders?view=new» (البادئة من adminHref) */
export function ordersViewPath(view: OrderViewKey | null): string {
  return view ? `/orders?view=${view}` : "/orders";
}

/** مسار صفحة الطلب داخل اللوحة برمزه: «/orders/TD-00042» */
export function orderPath(code: string): string {
  return `/orders/${encodeURIComponent(code)}`;
}

/** هل الطلب قائم (لم يُسلَّم ولم يُلغَ)؟ */
export function isOpenStage(stage: RequestStage): boolean {
  return stage !== "delivered" && stage !== "cancelled";
}

/** نص البحث في القائمة: الرمز والعميل والسيارة والخدمة والمدينة والجوال (كما يراه الموظف) */
export function orderSearchText(
  row: Pick<
    OrderListRow,
    | "code"
    | "customer_name"
    | "vehicle_label"
    | "service_label"
    | "city_name"
    | "phone_search"
  >,
): string {
  return [
    row.code,
    row.code.replace(/^TD-0*/, ""),
    row.customer_name,
    row.vehicle_label,
    row.service_label,
    row.city_name ?? "",
    row.phone_search,
  ].join(" ");
}
