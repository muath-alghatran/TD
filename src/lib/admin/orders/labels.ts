/**
 * أسماء ما يظهر في قسم الطلبات (برومت v3.0 §5.3): النوع وطريقة الاستلام ونوع البند وما ينقص العميل،
 * ولون شارة كل مرحلة. أسماء المراحل وحالات الدفع من src/lib/domain/transitions.ts (تعريف واحد).
 * ثوابت صافية: آمنة لمكوّنات العميل.
 */
import type {
  Fulfillment,
  RequestItemType,
  RequestKind,
  RequestStage,
} from "@/lib/domain/types";

/** في الجدول والشرائح */
export const KIND_LABELS: Readonly<Record<RequestKind, string>> = {
  booking: "حجز",
  part: "قطع",
  keys: "مفاتيح",
  tasfiya: "تصفية",
  tow: "سطحة",
};

/** بجانب رمز الطلب في صفحته */
export const KIND_TITLES: Readonly<Record<RequestKind, string>> = {
  booking: "طلب حجز",
  part: "طلب قطع",
  keys: "طلب طقم مفاتيح",
  tasfiya: "طلب تصفية",
  tow: "طلب سطحة",
};

export const FULFILLMENT_LABELS: Readonly<Record<Fulfillment, string>> = {
  fit: "تركيب في المركز",
  pickup: "استلام من المركز",
  ship: "توصيل للمدن",
  local: "توصيل داخل حائل",
};

export const ITEM_TYPE_LABELS: Readonly<Record<RequestItemType, string>> = {
  part: "قطعة",
  labor: "شغل يد",
  key_set: "طقم مفاتيح",
  tasfiya: "تصفية",
  tow: "سطحة",
  service: "خدمة",
};

/** ما ينقص في «بانتظار بيانات منك» (requests.awaiting_fields) */
export const AWAITING_FIELD_LABELS: Readonly<Record<string, string>> = {
  vin: "رقم الهيكل",
  address: "العنوان",
};

export function awaitingFieldsText(
  fields: readonly string[] | null | undefined,
): string {
  const names = (fields ?? []).map((f) => AWAITING_FIELD_LABELS[f] ?? f);
  return names.join(" و");
}

/** لون شارة المرحلة (Chip): المشبع لما ينتظر إجراء المشرف الآن فقط */
export type StageTone = "live" | "accent" | "outline" | "neutral" | "dashed";

export const STAGE_TONES: Readonly<Record<RequestStage, StageTone>> = {
  requested: "live",
  awaiting_data: "dashed",
  confirmed: "accent",
  paid: "accent",
  prep: "outline",
  install: "outline",
  ready: "outline",
  shipped: "outline",
  delivered: "neutral",
  cancelled: "dashed",
};

/** اسم مصدر الشحن إن لم يُقرأ من جدول origins */
export const ORIGIN_FALLBACK_NAMES: Readonly<Record<string, string>> = {
  hail: "حائل",
  riyadh: "الرياض",
};

/** طريقة التسليم في المدينة لكل مصدر (cities.delivery_method) */
export const DELIVERY_METHOD_LABELS: Readonly<Record<string, string>> = {
  door: "للباب",
  branch: "من فرع الناقل",
  freight_office: "من مكتب نقل المدن",
};
