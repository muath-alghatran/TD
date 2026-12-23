/**
 * تسجيل الطلب المفقود — أصل استراتيجي من اليوم الأول (برومت v3.0 §4.1 و§5.8): يُكتب في جدول demand_gap
 * بدالة القاعدة log_demand_gap عبر Server Action، لا في localStorage. التوقيع القديم باقٍ فيعمل مناديه
 * (بحث القطع، وإلغاء طلب قطعة من لوحة التحكم)، والسبب النصي القديم يُطابَق على أسباب القاعدة الخمسة.
 * فشل التسجيل لا يوقف تجربة المستخدم، ولا يُرمى منه.
 */
import { logDemandGapAction } from "@/lib/actions/orders";

export interface DemandGapEntry {
  oemNumber: string;
  partName: string;
  make: string;
  model: string;
  year: number;
  cityName: string;
  /** نص العميل كما كتبه — مثل سيارة غير موجودة في القائمة (DemandGap.searchText) */
  searchText?: string;
  reason: string;
  createdAt: string;
}

export type DemandGapReason = "no_result" | "unavailable" | "removed_item" | "out_of_scope" | "other";

/** سبب نصي (من متتبع البحث أو لوحة التحكم) إلى سبب القاعدة */
export function demandGapReason(text: string): DemandGapReason {
  const reason = text.trim();
  if (["no_result", "unavailable", "removed_item", "out_of_scope", "other"].includes(reason)) return reason as DemandGapReason;
  if (reason.includes("لا نتيجة") || reason.includes("ما لقيت")) return "no_result";
  if (reason.includes("خارج النطاق")) return "out_of_scope";
  if (reason.includes("غير متوفر") || reason.includes("ما توفرت")) return "unavailable";
  if (reason.includes("أُلغي") || reason.includes("حُذف")) return "removed_item";
  return "other";
}

/** الإدخال كما تقبله القاعدة (حقول فارغة تُحذف، والسنة 0 تعني بلا سنة) */
export function demandGapPayload(entry: Omit<DemandGapEntry, "createdAt">): Record<string, unknown> {
  const text = (value: string) => value.trim() || undefined;
  return {
    reason: demandGapReason(entry.reason),
    oem_number: text(entry.oemNumber),
    part_name: text(entry.partName),
    make: text(entry.make),
    model: text(entry.model),
    year: entry.year >= 1950 ? entry.year : null,
    city_name: text(entry.cityName),
    search_text: entry.searchText?.trim() ? entry.searchText.trim().slice(0, 300) : null,
  };
}

export function logDemandGap(entry: Omit<DemandGapEntry, "createdAt">): void {
  if (typeof window === "undefined") return;
  void logDemandGapAction(demandGapPayload(entry)).catch(() => {
    // تسجيل غير حرج — فشله لا يوقف تجربة المستخدم
  });
}

/**
 * قراءة قديمة لصفحة «الطلب المفقود» في اللوحة القديمة (legacy): لم يعد في المتصفح ما يُقرأ، وقراءة الجدول
 * في اللوحة الجديدة (src/app/admin). تبقى دالة فارغة حتى تُحذف تلك الصفحة.
 */
export function listDemandGaps(): DemandGapEntry[] {
  return [];
}
