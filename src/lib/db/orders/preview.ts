/**
 * معاينة الطلب قبل الإرسال (برومت v3.0 §4.3 و§4.4، ومواصفة الشحن 5.1 و5.2 مع الملحقين أ وب): بنود السلة
 * بأسعارها، وطرق الاستلام المتاحة، ورسوم الشحن رقماً واحداً، والإجمالي، والوعد بمدى يغطي المصدرين.
 * دالة صافية فوق src/lib/domain (السعر والرسوم وأهلية الشحن كما يحسبها submit_order في القاعدة)، آمنة
 * لمكوّنات العميل: الخادم يرسل الجداول اللازمة لبنود السلة مرة (loadOrderTables)، والمتصفح يعيد الحساب
 * فوراً مع كل تغيير في الكمية أو المدينة. والحكم الأخير للقاعدة عند الإرسال: السعر والرسوم يُعاد حسابهما
 * هناك، وما يُحفظ في الطلب هو ما يلتزم به المركز.
 */
import type { WarrantyRuleRow } from "@/data/warranty-rules";
import type { PublicPrice } from "@/lib/db/prices/resolve";
import { resolvePublicPrice } from "@/lib/db/prices/resolve";
import { cartSubtotal, lineTotal, orderTotal, type CartSubtotal } from "@/lib/domain/pricing";
import {
  blockedItemsMessage,
  fulfillmentOptions,
  needsVin,
  SHIPPING_QUOTE_TEXT,
  shippingQuote,
  type BlockedItem,
  type DefaultBox,
  type FulfillmentOption,
  type ShippingQuoteReason,
  type ShippingRate,
} from "@/lib/domain/shipping";
import type { Fulfillment, Instant } from "@/lib/domain/types";
import { riyadhDate } from "@/lib/domain/working-hours";
import { cartLineKey, clampQuantity, coverRange, workDaysText, type CartItem, type ItemVehicle, type PromiseRange } from "./cart";

/** أعمدة part_types التي تلزم السلة والإتمام */
export interface OrderPartType {
  key: string;
  name: string;
  category_key: string;
  default_box: DefaultBox | null;
  ship_policy: "ship" | "ground_only" | "freight" | "centre_only";
  separate_carton: boolean;
  carrier_approval_required: boolean;
  vin_exempt: boolean;
}

/** طريقة التسليم في المدينة لكل مصدر (cities.delivery_method) */
export type DeliveryMethod = "door" | "branch" | "freight_office";

export interface OrderCity {
  id: string;
  name_ar: string;
  region: string | null;
  kind: "city" | "governorate";
  fee_zone_id: string | null;
  /** { hail | riyadh: door | branch | freight_office } */
  delivery_method: Record<string, string>;
  active: boolean;
}

export interface OrderLane {
  city_id: string;
  origin_id: string;
  ship_days_min: number | null;
  ship_days_max: number | null;
}

export interface OrderOrigin {
  id: string;
  name: string;
  city: string;
}

/** موسم شحن (الإعداد seasons): أيام تُضاف لشحن كل منطقة، ومدن موقوفة، وسطر تنبيه للعميل */
export interface OrderSeason {
  from: string;
  to: string;
  extra_days?: Record<string, number>;
  paused_cities?: string[];
  note?: string;
}

export interface OrderSettings {
  show_prices: boolean;
  city_delivery_enabled: boolean;
  local_delivery_enabled: boolean;
  vin_required_for_delivery: boolean;
  volumetric_divisor: number;
  weight_rounding_kg: number;
  max_parcel_kg: number;
  free_shipping_threshold: number | null;
  seasons: OrderSeason[];
}

/** أيام التوريد من محرك الوعد (التجهيز حتى التسليم في المركز أو تسليم الناقل) */
export interface SupplyDays {
  min: number;
  max: number;
}

/** ما يرسله الخادم للمتصفح لبنود السلة: جداول عامة (بلا تكلفة ولا مخزون) */
export interface OrderTables {
  /** أنواع القطع المنشورة من بنود السلة فقط */
  partTypes: OrderPartType[];
  grades: { key: string; name: string }[];
  /** صفوف الأسعار العامة لبنود السلة (العام وأجيال سياراتها) — فارغة مع إطفاء «إظهار الأسعار» */
  prices: PublicPrice[];
  warrantyRules: Pick<WarrantyRuleRow, "category_key" | "grade_key" | "months">[];
  /** مدن التوصيل المفعّلة بترتيبها */
  cities: OrderCity[];
  zones: { id: string; name: string }[];
  rates: ShippingRate[];
  lanes: OrderLane[];
  origins: OrderOrigin[];
  settings: OrderSettings;
  supply: SupplyDays;
  /**
   * قطع في مخزون حائل (مفتاح «القطعة|الجودة»): true متوفرة، false غير متوفرة، والغائب غير معروف. المخزون
   * يقرؤه الموظفون فقط اليوم، فالخريطة فارغة حتى تُضاف دالة عامة له (تقرير الوكيل).
   */
  hailStock: Record<string, boolean>;
}

export type OrderLineState = "ok" | "unpublished" | "unavailable";

export interface OrderLine {
  key: string;
  item_ref: string;
  name: string;
  grade: string | null;
  grade_name: string;
  quantity: number;
  vehicle: ItemVehicle | null;
  /** بالهللة، أو null = «بعد التأكيد» */
  unit_price: number | null;
  line_total: number | null;
  warranty_months: number | null;
  price_scope: "generation" | "general" | null;
  /** ok، أو القطعة لم تعد في المتجر، أو غير متوفرة حالياً — غير ok يُحذف قبل الإرسال */
  state: OrderLineState;
}

export type ShippingState = "none" | "choose_city" | "ok" | "needs_quote" | "blocked";

export interface ShippingPreview {
  state: ShippingState;
  /** بالهللة: رقم واحد للطلب، أو null («بعد التأكيد» أو لا شحن) */
  fee: number | null;
  free: boolean;
  reason: ShippingQuoteReason | "city_paused" | null;
  /** نص للعميل، أو null */
  message: string | null;
  blocked_items: BlockedItem[];
  /** فيه قطعة بخدمة برية (الدينمو والسلف): أيامها تتأكد في رسالة التأكيد */
  ground_only: boolean;
}

export interface PromiseLeg {
  label: string;
  min: number;
  max: number;
}

export type LikelyOrigin = "hail" | "riyadh" | null;

export interface PromisePreview {
  /** أيام عمل من الدفع، أو null بلا مدد معروفة للمدينة */
  range: PromiseRange | null;
  likely_origin: LikelyOrigin;
  /** «خلال 5-9 أيام عمل من الدفع» */
  text: string;
  /** «تُشحن من الرياض في الأغلب» … */
  origin_text: string;
  /** «كيف حسبنا الموعد» */
  legs: PromiseLeg[];
  /** طريقة التسليم في المدينة، أو null (غير محددة، أو تختلف بين المصدرين) */
  delivery_method: DeliveryMethod | null;
  delivery_text: string | null;
  /** سطر تنبيه الموسم إن وُجد */
  season_note: string | null;
}

export interface OrderPreview {
  lines: OrderLine[];
  /** البنود الصالحة للإرسال */
  orderable: OrderLine[];
  subtotal: CartSubtotal;
  options: FulfillmentOption[];
  shipping: ShippingPreview;
  /** الإجمالي بالهللة، أو null ما دام جزء منه «بعد التأكيد» */
  total: number | null;
  needs_vin: boolean;
  promise: PromisePreview | null;
  city: OrderCity | null;
}

export interface OrderPreviewInput {
  items: readonly CartItem[];
  fulfillment: Fulfillment | null;
  city_id: string | null;
  /** لحظة الحساب: لتواريخ سريان الشرائح والمواسم */
  at?: Instant | null;
}

export const FULFILLMENT_LABEL: Readonly<Record<Fulfillment, string>> = {
  fit: "تركيب في المركز بموعد",
  pickup: "استلام من المركز",
  ship: "توصيل لمدينتك",
  local: "توصيل داخل حائل",
};

export const DELIVERY_METHOD_TEXT: Readonly<Record<DeliveryMethod, string>> = {
  door: "التوصيل لباب البيت",
  branch: "الاستلام من فرع شركة الشحن في مدينتك",
  freight_office: "الاستلام من مكتب نقل المدن في مدينتك",
};

export const ORIGIN_TEXT = {
  hail: "تُشحن من مخزون حائل في الأغلب",
  riyadh: "تُشحن من الرياض في الأغلب",
  unknown: "تُشحن من مخزون حائل أو من الرياض حسب التوفر",
  confirm: "والمصدر والتاريخ الأكيدان في رسالة التأكيد",
} as const;

export const LINE_STATE_TEXT: Readonly<Record<Exclude<OrderLineState, "ok">, string>> = {
  unpublished: "هذي القطعة ما عادت في المتجر، احذفها من السلة",
  unavailable: "غير متوفرة حالياً، احذفها من السلة",
};

export const VIN_HINT_TEXT = "تقدر ترسل الطلب بدونه ونطلبه منك بعد الإرسال، والعدّاد يتوقف لين توصلنا بياناتك.";
export const SHIPPING_FEE_NOTE = "الرسوم حسب المدينة وحجم الكرتون";
export const SHIPPING_PENDING_TEXT = "بعد التأكيد";
export const CITY_PAUSED_TEXT = "التوصيل لهذي المدينة متوقف مؤقتاً. اختر الاستلام من المركز أو التركيب عندنا.";

/** مفتاح مخزون حائل للقطعة وجودتها */
export function stockKey(itemRef: string, grade: string | null): string {
  return `${itemRef}|${grade ?? ""}`;
}

function isDeliveryMethod(value: unknown): value is DeliveryMethod {
  return value === "door" || value === "branch" || value === "freight_office";
}

/** الموسم الساري في يوم (بتوقيت الرياض)، أو null */
export function activeSeason(seasons: readonly OrderSeason[], at: Instant): OrderSeason | null {
  const day = riyadhDate(at);
  return seasons.find((s) => s.from <= day && day <= s.to) ?? null;
}

/** بنود السلة بأسمائها وأسعارها لسيارة كل بند: سعر الجيل، ثم العام، ثم null */
export function orderLines(tables: Pick<OrderTables, "partTypes" | "grades" | "prices" | "warrantyRules" | "settings">, items: readonly CartItem[]): OrderLine[] {
  const types = new Map(tables.partTypes.map((t) => [t.key, t]));
  const grades = new Map(tables.grades.map((g) => [g.key, g.name]));
  return items.map((item) => {
    const type = types.get(item.item_ref);
    const quantity = clampQuantity(item.quantity);
    const resolved = resolvePublicPrice(
      tables.settings.show_prices ? tables.prices : [],
      { item_type: "part", item_ref: item.item_ref, grade: item.grade, generation_id: item.vehicle?.generation_id ?? null },
      { context: type ? { category_key: type.category_key, grade: item.grade } : null, rules: tables.warrantyRules },
    );
    const gradeKnown = item.grade !== null && grades.has(item.grade);
    const state: OrderLineState = !type || !gradeKnown ? "unpublished" : resolved.available === false ? "unavailable" : "ok";
    return {
      key: cartLineKey(item),
      item_ref: item.item_ref,
      name: type?.name ?? item.item_ref,
      grade: item.grade,
      grade_name: (item.grade && grades.get(item.grade)) || "",
      quantity,
      vehicle: item.vehicle,
      unit_price: state === "ok" ? resolved.price : null,
      line_total: state === "ok" ? lineTotal(resolved.price, quantity) : null,
      warranty_months: resolved.warranty_months,
      price_scope: resolved.scope,
      state,
    };
  });
}

/** هل كل البنود في مخزون حائل؟ true الكل، false فيه ما ليس فيه، null غير معروف */
export function allInHailStock(lines: readonly Pick<OrderLine, "item_ref" | "grade">[], hailStock: Readonly<Record<string, boolean>>): boolean | null {
  if (lines.length === 0) return null;
  let all = true;
  for (const line of lines) {
    const known = hailStock[stockKey(line.item_ref, line.grade)];
    if (known === undefined) return null;
    if (!known) all = false;
  }
  return all;
}

function laneRange(lane: OrderLane | undefined, extra: number): PromiseRange | null {
  if (!lane || lane.ship_days_min === null) return null;
  const min = lane.ship_days_min + extra;
  return { min, max: Math.max(min, (lane.ship_days_max ?? lane.ship_days_min) + extra) };
}

function plus(a: PromiseRange, b: PromiseRange): PromiseRange {
  return { min: a.min + b.min, max: a.max + b.max };
}

function originText(likely: LikelyOrigin): string {
  return `${likely ? ORIGIN_TEXT[likely] : ORIGIN_TEXT.unknown}، ${ORIGIN_TEXT.confirm}.`;
}

/**
 * الوعد قبل الاعتماد (الملحق ب 5.1): مدى أيام عمل من الدفع يغطي المصدرين، والمصدر المرجّح من مخزون حائل.
 * - في المركز (تركيب، استلام، داخل حائل): مدى التوريد من محرك الوعد، ونفس اليوم إن كانت القطع في حائل.
 * - التوصيل للمدن: من مخزون حائل = أيام شحن المدينة من حائل؛ ومن الرياض = التوريد + أيام شحنها من
 *   الرياض؛ وحائل بعد وصول الناقص من الرياض = التوريد + أيام شحنها من حائل. المدى أصغر الأدنى وأكبر
 *   الأعلى بين ما يمكن، وأيام الموسم تُضاف لمنطقة المدينة.
 */
export function orderPromise(input: {
  fulfillment: Fulfillment;
  city: OrderCity | null;
  lanes: readonly OrderLane[];
  supply: SupplyDays;
  inHailStock: boolean | null;
  season?: OrderSeason | null;
}): PromisePreview | null {
  const { fulfillment, city, supply, inHailStock } = input;
  const supplyRange: PromiseRange = { min: Math.max(0, supply.min), max: Math.max(supply.min, supply.max) };
  const likely: LikelyOrigin = inHailStock === null ? null : inHailStock ? "hail" : "riyadh";
  const seasonNote = input.season?.note?.trim() || null;

  if (fulfillment !== "ship") {
    const range: PromiseRange = inHailStock === true ? { min: 0, max: supplyRange.max } : supplyRange;
    const where = fulfillment === "fit" ? "تجهز للتركيب" : fulfillment === "pickup" ? "تجهز للاستلام" : "توصلك داخل حائل";
    const sameDay = inHailStock === false ? "" : "، ونفس اليوم إذا كانت في مخزون حائل";
    return {
      range,
      likely_origin: likely,
      text: `${where} خلال ${workDaysText(supplyRange)} من الدفع${sameDay}`,
      origin_text: `${inHailStock === true ? "من مخزون حائل في الأغلب" : inHailStock === false ? "تجينا من الرياض في الأغلب" : "من مخزون حائل أو من الرياض حسب التوفر"}، ${ORIGIN_TEXT.confirm}.`,
      legs: [{ label: fulfillment === "fit" ? "التوريد والتركيب في المركز" : "التوريد إلى حائل", min: supplyRange.min, max: supplyRange.max }],
      delivery_method: null,
      delivery_text: null,
      season_note: seasonNote,
    };
  }

  if (!city) return null;
  const extra = Math.max(0, Math.floor(input.season?.extra_days?.[city.fee_zone_id ?? ""] ?? 0));
  const fromHail = laneRange(
    input.lanes.find((l) => l.city_id === city.id && l.origin_id === "hail"),
    extra,
  );
  const fromRiyadh = laneRange(
    input.lanes.find((l) => l.city_id === city.id && l.origin_id === "riyadh"),
    extra,
  );
  const candidates: PromiseRange[] = [];
  if (fromHail && inHailStock !== false) candidates.push(fromHail);
  if (fromHail && inHailStock !== true) candidates.push(plus(supplyRange, fromHail));
  if (fromRiyadh) candidates.push(plus(supplyRange, fromRiyadh));
  const range = coverRange(candidates);
  const ship = coverRange([fromHail, fromRiyadh].filter((r): r is PromiseRange => r !== null));

  const methods = [...new Set(Object.values(city.delivery_method ?? {}).filter(isDeliveryMethod))];
  const byLikely = likely ? city.delivery_method?.[likely] : undefined;
  const method: DeliveryMethod | null = isDeliveryMethod(byLikely) ? byLikely : methods.length === 1 ? methods[0] : null;
  const legs: PromiseLeg[] = [];
  if (range && ship) {
    legs.push({ label: inHailStock === true ? "التجهيز (من مخزون حائل، أو التوريد من الرياض)" : "التجهيز والتوريد", min: inHailStock === false ? supplyRange.min : 0, max: supplyRange.max });
    legs.push({ label: `الشحن إلى ${city.name_ar}`, min: ship.min, max: ship.max });
  }
  return {
    range,
    likely_origin: likely,
    text: range ? `توصل ${city.name_ar} خلال ${workDaysText(range)} من الدفع` : `موعد التوصيل إلى ${city.name_ar} نأكده لك في رسالة التأكيد`,
    origin_text: originText(likely),
    legs,
    delivery_method: method,
    delivery_text: method ? DELIVERY_METHOD_TEXT[method] : null,
    season_note: seasonNote,
  };
}

const NO_SHIPPING: ShippingPreview = { state: "none", fee: null, free: false, reason: null, message: null, blocked_items: [], ground_only: false };

/** معاينة الطلب كله: البنود والمجموع وطرق الاستلام والرسوم والإجمالي والوعد */
export function buildOrderPreview(tables: OrderTables, input: OrderPreviewInput): OrderPreview {
  const at = input.at ?? null;
  const lines = orderLines(tables, input.items);
  const orderable = lines.filter((l) => l.state === "ok");
  const subtotal = cartSubtotal(orderable);
  const shippingLines = orderable.map((l) => ({ item_ref: l.item_ref, quantity: l.quantity, item_type: "part" }));
  const options = fulfillmentOptions({ items: shippingLines, partTypes: tables.partTypes, settings: tables.settings });
  const fulfillment = input.fulfillment && options.some((o) => o.key === input.fulfillment && o.visible) ? input.fulfillment : null;
  const city = fulfillment === "ship" ? (tables.cities.find((c) => c.id === input.city_id) ?? null) : null;
  const season = at === null ? null : activeSeason(tables.settings.seasons, at);

  let shipping: ShippingPreview = NO_SHIPPING;
  if (fulfillment === "ship") {
    const shipOption = options.find((o) => o.key === "ship");
    if (shipOption && !shipOption.available) {
      shipping = { ...NO_SHIPPING, state: "blocked", reason: "centre_only", message: shipOption.reason };
    } else if (!city) {
      shipping = { ...NO_SHIPPING, state: "choose_city", message: SHIPPING_QUOTE_TEXT.city_unknown };
    } else if (season?.paused_cities?.includes(city.id)) {
      shipping = { ...NO_SHIPPING, state: "blocked", reason: "city_paused", message: CITY_PAUSED_TEXT };
    } else {
      const quote = shippingQuote({
        items: shippingLines,
        partTypes: tables.partTypes,
        city,
        zones: tables.zones,
        tiers: tables.rates,
        settings: tables.settings,
        items_subtotal: subtotal.subtotal,
        at,
      });
      shipping = {
        state: quote.status,
        fee: quote.fee,
        free: quote.basis?.free_shipping ?? false,
        reason: quote.reason,
        message: quote.status === "blocked" ? (quote.message ?? blockedItemsMessage(quote.blocked_items)) : quote.message,
        blocked_items: quote.blocked_items,
        ground_only: quote.basis?.ground_only ?? false,
      };
    }
  }

  const total = orderTotal({ items_subtotal: subtotal.subtotal, shipping_fee: shipping.fee, needs_shipping_fee: fulfillment === "ship" });
  const promise =
    fulfillment === null || orderable.length === 0
      ? null
      : orderPromise({ fulfillment, city, lanes: tables.lanes, supply: tables.supply, inHailStock: allInHailStock(orderable, tables.hailStock), season });

  return {
    lines,
    orderable,
    subtotal,
    options,
    shipping,
    total: orderable.length === 0 ? null : total,
    needs_vin: needsVin({ fulfillment, items: shippingLines, partTypes: tables.partTypes, settings: tables.settings }),
    promise,
    city,
  };
}

/**
 * سطر الوعد في صفحة القطعة قبل اختيار المدينة (الملحق ب 5.1): المصدر المرجّح ومدى أيام يغطي المصدرين —
 * من مخزون حائل نفس اليوم، ومن الرياض مدى التوريد — والتوصيل للمدن تُضاف له أيام الشحن في إتمام الطلب.
 */
export function partPromiseLine(supply: SupplyDays, inHailStock: boolean | null): { text: string; origin: string } {
  const range: PromiseRange = { min: Math.max(0, supply.min), max: Math.max(supply.min, supply.max) };
  const text =
    inHailStock === true
      ? "جاهزة في مخزون حائل: تجهز نفس يوم الدفع في الدوام"
      : inHailStock === false
        ? `تجهز خلال ${workDaysText(range)} من الدفع`
        : `تجهز خلال ${workDaysText(range)} من الدفع، ونفس اليوم إذا كانت في مخزون حائل`;
  const origin = inHailStock === true ? "المصدر المرجّح مخزون حائل" : inHailStock === false ? "المصدر المرجّح الرياض" : "من مخزون حائل أو من الرياض حسب التوفر";
  return { text, origin };
}
