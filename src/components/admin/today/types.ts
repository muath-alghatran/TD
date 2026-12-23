/**
 * أشكال بيانات «اليوم» والمواعيد: كائنات JSON بسيطة تمر من الخادم (src/lib/db/admin/today.ts وappointments.ts)
 * إلى مكوّنات العميل كما هي. ثوابت وأنواع فقط، فتستوردها مكوّنات العميل.
 */
import type { OrderClock, OrderViewKey } from "@/lib/admin/orders/views";
import type { RequestKind, RequestStage } from "@/lib/domain/types";

/** مجموعة الخدمة: الميزان والكهرباء (specialty الخدمة)، و«أخرى» لما لا خدمة مصنفة فيه */
export type ServiceGroup = "alignment" | "electrical" | "other";

export const SERVICE_GROUPS: readonly ServiceGroup[] = ["alignment", "electrical", "other"];

export const SERVICE_GROUP_LABELS: Readonly<Record<ServiceGroup, string>> = {
  alignment: "الميزان وعضلات السيارة",
  electrical: "الكهرباء",
  other: "أخرى",
};

export type CounterKey = OrderViewKey | "appointments_today";

export type TodayCounters = Record<CounterKey, number>;

/** طلب في طابور وعد 12 ساعة، أو في طابور مهلة الدفع المنتهية */
export interface TodayQueueItem {
  id: string;
  code: string;
  kind: RequestKind;
  stage: RequestStage;
  customer_name: string;
  service_label: string;
  vehicle_label: string;
  submitted_at: string;
  /** reply: وعد الرد قبل الاعتماد، payment: مهلة رابط الدفع انتهت */
  queue: "reply" | "payment";
  clock: OrderClock;
  /** الباقي بالملي ثانية وقت الحساب (للترتيب والاختبار)، أو null والعدّاد متوقف */
  remaining_ms: number | null;
  overdue: boolean;
  /** في آخر ساعتين ولم ينتهِ */
  urgent: boolean;
  /** ينتظر التسعير: قبل الاعتماد وفيه بند بلا سعر */
  awaiting_pricing: boolean;
}

/** موعد في خط اليوم أو صفحة المواعيد */
export interface TodaySlot {
  id: string;
  code: string;
  kind: RequestKind;
  stage: RequestStage;
  /** «HH:MM» */
  time: string;
  date: string;
  /** معتمد (approved_time) أم مقترح من العميل */
  approved: boolean;
  customer_name: string;
  /** الجوال مخفياً جزئياً لمن لا يملك view_full_phone */
  customer_phone: string;
  vehicle_label: string;
  service_label: string;
  services: string[];
  problem_text: string | null;
  /** مجموعات الخدمة التي يمسها الطلب (واحدة على الأقل) */
  groups: ServiceGroup[];
}

export type TodayAlertKind = "promise_risk" | "promise_broken" | "shipment_review" | "shipment_late" | "return_damage" | "needs_attention" | "price_request" | "discount_request";

export interface TodayAlert {
  id: string;
  kind: TodayAlertKind;
  title: string;
  detail: string;
  /** مسار داخل اللوحة */
  href: string;
  /** يستحق لون الحالة الحية (متأخر أو مكسور) */
  hot: boolean;
}

export interface TodayData {
  /** ISO وقت الحساب */
  now: string;
  /** هل الموظف قائد (طلبات التسعير والخصم له) */
  leader: boolean;
  counters: TodayCounters;
  /** وعد الرد 12 ساعة، مرتبة بالأقرب انتهاءً */
  queue: TodayQueueItem[];
  /** مهلة الدفع المنتهية */
  expired: TodayQueueItem[];
  /** مواعيد اليوم بالوقت */
  slots: TodaySlot[];
  alerts: TodayAlert[];
}

/** نتائج تنبيهات الجرس (قائمة تنبيهات) */
export interface BellItem {
  id: string;
  kind: "new_order" | "promise_risk" | "price_request" | "discount_request" | "shipment_review" | "return_damage";
  title: string;
  body: string | null;
  href: string | null;
  at: string;
}

export interface SlotCapacity {
  alignment: number | null;
  electrical: number | null;
}
