/**
 * قاعدة السعر والضمان ومجاميع الطلب (برومت v3.0: القرارات 4 إلى 6 و13، والقسمان 4.2 و5.3، وخطة v3.0
 * القسم 2.2). نسختها SQL في resolve_price، واختبار الإرسال (src/lib/db/orders/submit.db.test.ts) يقارن معاينة
 * الطلب المحسوبة هنا بما تحفظه القاعدة.
 * - السعر = سعر الجيل المخصص إذا كان صفه موجوداً وسعره غير null، وإلا السعر العام (generation_id null)،
 *   وإلا null («السعر بعد التأكيد»).
 * - الضمان من صف السعر المختار إن وُجد warranty_months، وإلا warranty_rules لفئة القطعة والجودة، وإلا null.
 * المبالغ بالهللة، والسعر نهائي للعميل في وضعي الضريبة (القرار 14).
 */
import type { WarrantyRuleRow } from "@/data/warranty-rules";
import type { Fulfillment, PaymentType } from "./types";

export { vatFromInclusive } from "./vat";

/** prices.item_type */
export type PriceItemType = "part" | "labor" | "key_set" | "tasfiya" | "tow";

/** مفتاح السعر: النوع والمرجع والجودة والجيل (null = السعر العام) */
export interface PriceKey {
  item_type: PriceItemType | string;
  /** part_key، أو slug الخدمة، أو id الطقم، أو slug التصفية، أو مفتاح شريحة السطحة */
  item_ref: string;
  /** agency | first، أو null لما بلا جودة */
  grade: string | null;
  generation_id: string | null;
}

/** صف prices (الأعمدة التي تلزم القاعدة) */
export interface PriceRow extends PriceKey {
  price: number | null;
  warranty_months: number | null;
  available: boolean | null;
}

export type PriceSource = "generation" | "general";

export interface ResolvedPrice {
  /** بالهللة، أو null = «السعر بعد التأكيد» */
  price: number | null;
  source: PriceSource | null;
  /** الصف الذي أعطى السعر */
  row: PriceRow | null;
  available: boolean | null;
}

function sameTarget(row: PriceKey, key: PriceKey): boolean {
  return row.item_type === key.item_type && row.item_ref === key.item_ref && (row.grade ?? null) === (key.grade ?? null);
}

/** السعر لسيارة العميل: تخصيص الجيل، ثم العام، ثم null */
export function resolvePrice<R extends PriceRow>(rows: readonly R[], key: PriceKey): ResolvedPrice {
  if (key.generation_id) {
    const specific = rows.find((r) => sameTarget(r, key) && r.generation_id === key.generation_id);
    if (specific && specific.price !== null) return { price: specific.price, source: "generation", row: specific, available: specific.available ?? null };
  }
  const general = rows.find((r) => sameTarget(r, key) && (r.generation_id ?? null) === null);
  if (general && general.price !== null) return { price: general.price, source: "general", row: general, available: general.available ?? null };
  return { price: null, source: null, row: null, available: null };
}

/** فئة القطعة وجودتها لقاعدة الضمان، أو null لما ليس قطعة */
export interface WarrantyContext {
  category_key: string;
  grade: string | null;
}

/** مدة الضمان بالأشهر: صف السعر المختار، ثم warranty_rules، ثم null («مدة الضمان تتحدد مع تأكيد السعر») */
export function resolveWarranty(
  resolved: Pick<ResolvedPrice, "row"> | null | undefined,
  context: WarrantyContext | null | undefined,
  rules: readonly Pick<WarrantyRuleRow, "category_key" | "grade_key" | "months">[],
): number | null {
  const fromRow = resolved?.row?.warranty_months ?? null;
  if (fromRow !== null) return fromRow;
  if (!context?.grade) return null;
  return rules.find((r) => r.category_key === context.category_key && r.grade_key === context.grade)?.months ?? null;
}

/** مجموع البند: سعر الوحدة × الكمية، أو null بلا سعر */
export function lineTotal(unitPrice: number | null | undefined, quantity: number): number | null {
  if (unitPrice === null || unitPrice === undefined) return null;
  return unitPrice * Math.max(0, Math.floor(quantity));
}

export interface SubtotalLine {
  unit_price: number | null;
  quantity: number;
  /** البند المحذوف أو الذي لم يتوفر لا يدخل المجموع */
  status?: string | null;
}

export interface CartSubtotal {
  /** المجموع، أو null إذا فيه بند نشط بلا سعر */
  subtotal: number | null;
  /** مجموع البنود المسعّرة وحدها */
  priced_total: number;
  unpriced_count: number;
  active_count: number;
}

/** مجموع السلة أو بنود الطلب النشطة */
export function cartSubtotal(lines: readonly SubtotalLine[]): CartSubtotal {
  let priced = 0;
  let unpriced = 0;
  let active = 0;
  for (const line of lines) {
    if ((line.status ?? "active") !== "active") continue;
    active++;
    const total = lineTotal(line.unit_price, line.quantity);
    if (total === null) unpriced++;
    else priced += total;
  }
  return { subtotal: unpriced > 0 ? null : priced, priced_total: priced, unpriced_count: unpriced, active_count: active };
}

/** خصم بمبلغ أو نسبة (طلب الخصم للقائد)، لا يتجاوز الأساس */
export function discountValue(base: number, discount: { amount?: number | null; percent?: number | null } | null | undefined): number {
  if (!discount || base <= 0) return 0;
  const raw = discount.amount != null ? discount.amount : discount.percent != null ? Math.round((base * discount.percent) / 100) : 0;
  return Math.min(base, Math.max(0, raw));
}

export interface OrderTotalInput {
  items_subtotal: number | null;
  /** null = «بعد التأكيد» أو لا شحن */
  shipping_fee: number | null;
  discount_amount?: number | null;
  /** طريقة الاستلام تحتاج رسوم توصيل (null يجعل الإجمالي «بعد التأكيد») */
  needs_shipping_fee: boolean;
}

/** الإجمالي: البنود + الشحن − الخصم، أو null ما دام جزء منه «بعد التأكيد» */
export function orderTotal(input: OrderTotalInput): number | null {
  if (input.items_subtotal === null) return null;
  if (input.needs_shipping_fee && input.shipping_fee === null) return null;
  const gross = input.items_subtotal + (input.shipping_fee ?? 0);
  return gross - discountValue(gross, { amount: input.discount_amount ?? null });
}

/**
 * أنواع المبلغ التي يختار منها المشرف عند الاعتماد: كامل، أو عربون بنسبة القائد إن وُجدت، أو كاش في
 * المركز. طلب التوصيل (للمدن أو داخل حائل) بالمبلغ كاملاً فقط (الملحق ب 5.3).
 */
export function allowedPaymentTypes(input: { fulfillment: Fulfillment | null | undefined; deposit_percent: number | null | undefined }): PaymentType[] {
  if (input.fulfillment === "ship" || input.fulfillment === "local") return ["full"];
  const types: PaymentType[] = ["full"];
  if (input.deposit_percent != null && input.deposit_percent > 0 && input.deposit_percent < 100) types.push("deposit");
  types.push("cash");
  return types;
}

/** العربون بنسبة القائد، مقرباً لأقرب هللة */
export function depositAmount(total: number, percent: number): number {
  return Math.round((total * percent) / 100);
}

/** المبلغ المطلوب في رابط الدفع أو عند الكاونتر حسب نوع المبلغ */
export function amountDue(input: { total: number | null; payment_type: PaymentType; deposit_percent?: number | null }): number | null {
  if (input.total === null) return null;
  if (input.payment_type === "deposit") return input.deposit_percent ? depositAmount(input.total, input.deposit_percent) : null;
  return input.total;
}

/** هامش الربح نسبةً من سعر العميل، أو null بلا سعر أو تكلفة (التكلفة للقائد وحده) */
export function marginPercent(price: number | null | undefined, cost: number | null | undefined): number | null {
  if (price == null || cost == null || price <= 0) return null;
  return ((price - cost) / price) * 100;
}

/** تنبيه المشرف: الهامش أقل من حد القائد. بلا حد لا تنبيه (القرار 13) */
export function isMarginLow(price: number | null | undefined, cost: number | null | undefined, thresholdPercent: number | null | undefined): boolean {
  if (thresholdPercent == null) return false;
  const margin = marginPercent(price, cost);
  return margin !== null && margin < thresholdPercent;
}

export const PRICE_PENDING_TEXT = "السعر بعد التأكيد";
export const CHOOSE_VEHICLE_TEXT = "اختر سيارتك لعرض السعر";

export type PriceDisplay = { state: "price"; amount: number } | { state: "pending"; text: string } | { state: "choose_vehicle"; text: string };

/**
 * ما يظهر للعميل مكان السعر (القسم 4.2): مع إطفاء show_prices «السعر بعد التأكيد» دائماً، وسعر القطعة
 * بعد اختيار السيارة وقبلها «اختر سيارتك لعرض السعر»، وما لا سعر له «السعر بعد التأكيد».
 */
export function priceDisplay(input: { price: number | null; show_prices: boolean; needs_vehicle?: boolean; has_vehicle?: boolean }): PriceDisplay {
  if (!input.show_prices) return { state: "pending", text: PRICE_PENDING_TEXT };
  if (input.needs_vehicle && !input.has_vehicle) return { state: "choose_vehicle", text: CHOOSE_VEHICLE_TEXT };
  if (input.price === null) return { state: "pending", text: PRICE_PENDING_TEXT };
  return { state: "price", amount: input.price };
}

/** مفتاح نصي ثابت للسعر — للخرائط والمقارنة (مطابق لقيد التفرد مع nulls not distinct) */
export function priceKeyString(key: PriceKey): string {
  return [key.item_type, key.item_ref, key.grade ?? "", key.generation_id ?? ""].join("|");
}
