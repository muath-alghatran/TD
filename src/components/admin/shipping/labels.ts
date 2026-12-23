/**
 * تسميات قسم الشحن (برومت v3.0 §5.5): حالات الشحنة بلون الشريحة، وأسباب «تحتاج تدخل»، وأنواع الإرجاع
 * ونتائج الفحص ومصير القطعة، وأسباب حركات المخزون، وأنواع الناقل وطرق التسليم. نصوص عربية بلهجة المركز
 * بلا أرقام مخترعة، ودوال صافية تعمل في الخادم والمتصفح.
 */
import type { ChipTone } from "../kit/Chip";
import type { CarrierClaimsRow, CarriersRow, CitiesRow, InventoryMovesRow, ReturnsRow, ShipmentsRow } from "@/lib/db/types";
import { SHIPMENT_STATUS_LABELS } from "@/lib/domain/transitions";
import { formatSar } from "@/lib/money";

export const shipmentStatusLabel = (status: ShipmentsRow["status"] | null): string => (status ? SHIPMENT_STATUS_LABELS[status] : "حالة غير معروفة");

export const SHIPMENT_STATUS_TONE: Readonly<Record<ShipmentsRow["status"], ChipTone>> = {
  created: "wait",
  picked_up: "neutral",
  in_transit: "neutral",
  out_for_delivery: "live",
  at_pickup_point: "live",
  delivered: "ok",
  failed: "spec",
  returned: "spec",
  lost: "spec",
};

export const SHIPMENT_KIND_LABELS: Readonly<Record<ShipmentsRow["kind"], string>> = {
  customer: "شحنة عميل",
  restock: "تموين",
  order_supply: "توريد لطلب",
  return: "إرجاع",
  reship: "إعادة شحن",
};

/** سبب علامة «تحتاج تدخل» كما تكتبه دوال الشحن، وما يفعله الموظف بعدها */
export function attentionReason(reason: string): { title: string; next: string } {
  switch (reason) {
    case "shipment_failed":
      return { title: "تعذّر التسليم", next: "تواصل مع العميل وصحّح العنوان أو الجوال، ثم سجّل «خرجت للتوصيل» من الشحنة." };
    case "shipment_returned":
      return { title: "رجعت الشحنة للمصدر", next: "اختر إعادة الشحن (شحنة جديدة بنوع إعادة شحن) أو الاسترداد من صفحة الطلب." };
    case "shipment_lost":
      return { title: "الشحنة مفقودة", next: "افتح مطالبة الناقل من صفحة الشحنة، ثم أعد الشحن أو استرد للعميل." };
    case "shipment_unknown_status":
      return { title: "حالة ناقل غير معروفة", next: "راجع التتبع عند الناقل وسجّل الحالة المقابلة يدوياً." };
    case "shipment_final":
    case "shipment_not_allowed":
      return { title: "تحديث من الناقل لا يطابق الحالة", next: "راجع التتبع عند الناقل، وغيّر الحالة يدوياً إن لزم (للقائد)." };
    case "arrival_incomplete":
      return { title: "وصل ناقص كراتين", next: "اتصل بالعميل وبالناقل، وافتح مطالبة، ثم أعد شحن الناقص أو استرد قيمته." };
    case "arrival_damaged":
      return { title: "وصل تالف", next: "اطلب صور التلف من العميل، وافتح مطالبة الناقل، ثم أعد الشحن أو استرد." };
    default:
      return { title: "الطلب يحتاج تدخلك", next: "افتح الطلب وراجع سجله." };
  }
}

/** نص علامة «تحتاج تدخل» للعرض: الرمز الإنجليزي من دوال القاعدة يُترجم، والنص العربي الحر يبقى كما كُتب */
export function attentionText(reason: string): string {
  return /^[a-z][a-z_]*$/.test(reason.trim()) ? attentionReason(reason.trim()).title : reason;
}

export const RETURN_TYPE_LABELS: Readonly<Record<ReturnsRow["type"], string>> = {
  withdrawal: "عدول",
  our_error: "خطأ منا",
  transit_damage: "تلف نقل",
  warranty: "ضمان",
};

export const RETURN_STATUS_LABELS: Readonly<Record<ReturnsRow["status"], string>> = {
  submitted: "بانتظار القرار",
  approved: "موافق عليه",
  rejected: "مرفوض",
  received: "وصلت القطعة",
  inspected: "تم الفحص",
  refunded: "تم الاسترداد",
  closed: "مغلق",
};

/** النتائج الأربع لفحص الإرجاع عند الوصول (الملحق ب 5.7) */
export const INSPECTION_RESULTS: readonly { key: NonNullable<ReturnsRow["inspection_result"]>; label: string; hint: string }[] = [
  { key: "restock", label: "سليمة، ترجع للمخزون", hint: "القطعة بحالتها الأصلية وتُباع من جديد" },
  { key: "supplier_claim", label: "عيب مصنعي، مطالبة المورد", hint: "ترجع للمورد حسب شروطه" },
  { key: "installed_reject", label: "مركّبة أو مستعملة، مرفوضة", hint: "لا ترجع للمخزون ولا يُسترد ثمنها" },
  { key: "transit_damaged", label: "تلف نقل، مطالبة الناقل", hint: "تُفتح مطالبة على الناقل بالصور" },
];

export const RETURN_BORNE_LABELS: Readonly<Record<NonNullable<ReturnsRow["shipping_borne_by"]>, string>> = {
  customer: "العميل",
  centre: "المركز",
};

export const CLAIM_KIND_LABELS: Readonly<Record<CarrierClaimsRow["kind"], string>> = { damage: "تلف", loss: "فقد" };
export const CLAIM_STATUS_LABELS: Readonly<Record<CarrierClaimsRow["status"], string>> = {
  open: "مفتوحة",
  accepted: "قبلها الناقل",
  partial: "قبول جزئي",
  rejected: "رفضها الناقل",
  closed: "مغلقة",
};

export const MOVE_REASON_LABELS: Readonly<Record<InventoryMovesRow["reason"], string>> = {
  reserve: "حجز لطلب",
  release: "فكّ حجز",
  commit: "صرف لطلب",
  restock_receive: "استلام تموين",
  return_restock: "رجع من إرجاع",
  adjust: "تصحيح بعد الجرد",
};

export const CARRIER_KIND_LABELS: Readonly<Record<CarriersRow["kind"], string>> = {
  platform: "منصة شحن",
  direct: "ناقل مباشر",
  freight: "نقل مدن",
  local: "توصيل محلي",
};

export const DELIVERY_METHOD_LABELS: Readonly<Record<NonNullable<CitiesRow["delivery_method"][string]>, string>> = {
  door: "إلى الباب",
  branch: "فرع الناقل",
  freight_office: "مكتب نقل المدن",
};

export const HANDOVER_LABELS: Readonly<Record<"pickup" | "dropoff", string>> = {
  pickup: "الناقل يستلم من الموقع",
  dropoff: "نودعها في فرع الناقل",
};

export const ORIGIN_NAMES: Readonly<Record<string, string>> = { hail: "حائل", riyadh: "الرياض" };

/** «850 ر.س» أو «—» للفارغ، بأرقام لاتينية */
export function sar(halalas: number | null | undefined): string {
  return halalas == null ? "—" : `${formatSar(halalas)} ر.س`;
}

/** «1.250 كجم» من الجرام */
export function kgText(grams: number | null | undefined): string {
  if (grams == null) return "—";
  const kg = grams / 1000;
  return `${Number.isInteger(kg) ? kg : kg.toFixed(kg < 10 ? 2 : 1).replace(/\.?0+$/, "")} كجم`;
}
