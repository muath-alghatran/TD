/**
 * السعر المعروض من صفوف الأسعار العامة (بلا تكلفة) — دالة صافية آمنة لمكوّنات العميل: الصفحة الثابتة
 * تمرر صفوف القطعة كلها (العام وتخصيصات الأجيال)، والمكوّن يختار بسيارة العميل. القاعدة نفسها
 * resolvePrice وresolveWarranty في src/lib/domain/pricing.ts (ونسختها SQL resolve_price).
 */
import type { WarrantyRuleRow } from "@/data/warranty-rules";
import { resolvePrice, resolveWarranty, type PriceKey, type WarrantyContext } from "@/lib/domain/pricing";
import type { PricesRow } from "../types";

/** صف سعر كما يصل الموقع: بلا معرّف ولا تكلفة ولا من عدّله */
export type PublicPrice = Pick<PricesRow, "item_type" | "item_ref" | "grade" | "generation_id" | "price" | "warranty_months" | "available">;

export interface ResolvedPublicPrice {
  /** بالهللة، أو null = «السعر بعد التأكيد» */
  price: number | null;
  /** من صف السعر المختار، ثم جدول الضمان لفئة القطعة وجودتها، ثم null */
  warranty_months: number | null;
  available: boolean | null;
  scope: "generation" | "general" | null;
}

export interface WarrantyLookup {
  context: WarrantyContext | null;
  rules: readonly Pick<WarrantyRuleRow, "category_key" | "grade_key" | "months">[];
}

export function resolvePublicPrice(rows: readonly PublicPrice[], key: PriceKey, warranty?: WarrantyLookup): ResolvedPublicPrice {
  const resolved = resolvePrice(rows, key);
  return {
    price: resolved.price,
    warranty_months: resolveWarranty(resolved, warranty?.context ?? null, warranty?.rules ?? []),
    available: resolved.available,
    scope: resolved.source,
  };
}

/** السعر العام لكل مرجع وجودة (بلا جيل) — للبطاقات قبل اختيار السيارة */
export function generalPrice(rows: readonly PublicPrice[], itemType: PublicPrice["item_type"], itemRef: string, grade: string | null): PublicPrice | null {
  return rows.find((r) => r.item_type === itemType && r.item_ref === itemRef && (r.grade ?? null) === grade && r.generation_id === null) ?? null;
}
