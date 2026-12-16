/**
 * رسوم الشحن والوزن المحتسب وأهلية الشحن (برومت v3.0 القسم 4.4، والملحق أ 4 و10.6 و10.7، والملحق ب 4
 * و10.6 و13 و16.2).
 * - الرسم = منطقة المدينة × شريحة الوزن المحتسب، من جدول القائد. رقم واحد للطلب يلتزم به المركز.
 * - الوزن المحتسب لكل كرتون = الأكبر بين الفعلي والحجمي (ط×ع×ر ÷ معامل واحد من الإعدادات)، مقرباً
 *   للأعلى بخطوة من الإعدادات. ويُقدَّر من الكرتون الافتراضي لنوع القطعة قبل الوزن الفعلي.
 * - السلة كرتون واحد من مجموع الحجوم والأوزان، إلا النوع المعلَّم «كرتون مستقل».
 * - فوق 30 كجم: تقسيم طروداً لا يتجاوز كل منها 30 كجم قبل نقل المدن. كرتون واحد فوق الحد أو نوع
 *   «نقل مدن» ← شريحة نقل المدن للمنطقة إن وُجدت، وإلا «طلب تسعير شحن» للقائد.
 */
import { isCompleteVin } from "@/lib/vin";
import { addressGaps, type AddressFields } from "./address";
import type { Fulfillment, Instant } from "./types";
import { riyadhDate } from "./working-hours";

/** part_types.ship_policy: يُشحن، أو بخدمة برية، أو نقل مدن دائماً، أو المركز فقط (لا يُشحن أبداً) */
export type ShipPolicy = "ship" | "ground_only" | "freight" | "centre_only";
export type ShippingLane = "parcel" | "freight";

/** part_types.default_box: الأبعاد بالسنتيمتر والوزن بالكيلوجرام */
export interface DefaultBox {
  l: number;
  w: number;
  h: number;
  weight_kg: number;
}

/** أعمدة part_types التي تلزم الشحن */
export interface ShippingPartType {
  key: string;
  name?: string | null;
  default_box: DefaultBox | null;
  ship_policy: ShipPolicy | string;
  separate_carton?: boolean | null;
  carrier_approval_required?: boolean | null;
  vin_exempt?: boolean | null;
}

/** بند في السلة أو الطلب */
export interface ShippingLine {
  /** part_key للقطعة */
  item_ref: string;
  quantity: number;
  /** الافتراضي part */
  item_type?: string | null;
  /** البند المحذوف أو الذي لم يتوفر لا يُشحن */
  status?: string | null;
}

/** أعمدة cities التي تلزم الرسوم */
export interface ShippingCity {
  id: string;
  name_ar?: string | null;
  active: boolean;
  fee_zone_id: string | null;
}

export interface FeeZone {
  id: string;
  name: string;
}

/** صف shipping_rates: الحد الأعلى للشريحة ورسمها بالهللة */
export interface ShippingRate {
  fee_zone_id: string;
  lane: ShippingLane | string;
  max_weight_kg: number | string;
  fee: number;
  effective_from?: string | null;
}

/** مفاتيح الإعدادات (خطة v3.0 القسم 3) */
export interface ShippingSettings {
  city_delivery_enabled: boolean;
  volumetric_divisor: number;
  weight_rounding_kg: number;
  max_parcel_kg: number;
  free_shipping_threshold?: number | null;
  /** أطول ضلع للطرد من بطاقة الناقل حين تُعبّأ، أو null بلا فحص */
  max_parcel_side_cm?: number | null;
}

/** التوصيل للمدن مطفأ افتراضياً كالإنتاج، ويفعّله إعداد التجربة */
export const DEFAULT_SHIPPING_SETTINGS: ShippingSettings = {
  city_delivery_enabled: false,
  volumetric_divisor: 5000,
  weight_rounding_kg: 1,
  max_parcel_kg: 30,
  free_shipping_threshold: null,
  max_parcel_side_cm: null,
};

/* ───────────── الوزن المحتسب ───────────── */

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

/** تقريب للأعلى بالخطوة (بلا خطوة يبقى كما هو): 19.6 بخطوة 1 ← 20، وبخطوة 0.5 ← 20 */
export function roundUpToStep(kg: number, step: number | null | undefined): number {
  const value = round6(Math.max(0, kg));
  if (!step || step <= 0) return value;
  return round6(Math.ceil(round6(value / step)) * step);
}

/** الوزن الحجمي: الحجم بالسنتيمتر المكعب ÷ المعامل */
export function volumetricKg(volumeCm3: number, divisor: number): number {
  return divisor > 0 ? round6(volumeCm3 / divisor) : 0;
}

/** كرتون بأبعاده أو بحجمه، ووزنه الفعلي */
export type CartonDims = { weight_kg: number } & ({ volume_cm3: number } | { l: number; w: number; h: number });

function volumeOf(c: CartonDims): number {
  return "volume_cm3" in c ? c.volume_cm3 : c.l * c.w * c.h;
}

/** الوزن المحتسب لكرتون: الأكبر بين الفعلي والحجمي، مقرباً للأعلى بالخطوة */
export function cartonChargeableKg(carton: CartonDims, divisor: number, step: number | null | undefined): number {
  return roundUpToStep(Math.max(carton.weight_kg, volumetricKg(volumeOf(carton), divisor)), step);
}

/** مجموع الوزن المحتسب للكراتين، كل كرتون وحده. شمعة في 70×40×35 بمعامل 5000 = 19.6، وبخطوة 1 = 20 */
export function chargeableWeight(cartons: readonly CartonDims[], divisor: number, step: number | null | undefined): number {
  return round6(cartons.reduce((sum, c) => sum + cartonChargeableKg(c, divisor, step), 0));
}

/* ───────────── كراتين السلة والطرود ───────────── */

/** قطعة واحدة بكرتونها الافتراضي */
export interface CartonUnit {
  item_ref: string;
  volume_cm3: number;
  weight_kg: number;
  longest_side_cm: number;
}

export interface CartonItem {
  item_ref: string;
  quantity: number;
}

export interface Carton {
  volume_cm3: number;
  weight_kg: number;
  /** أطول ضلع بين كراتين قطعه */
  longest_side_cm: number;
  /** «كرتون مستقل»: لا يُدمج مع غيره ولا يُقسم */
  separate: boolean;
  items: CartonItem[];
  units: CartonUnit[];
}

export interface CartPacking {
  cartons: Carton[];
  /** أنواع بلا كرتون افتراضي صالح */
  missing_box: string[];
  /** مراجع لا نوع قطعة لها */
  unknown: string[];
}

type PartTypesInput = readonly ShippingPartType[] | ReadonlyMap<string, ShippingPartType>;

function typeMap(partTypes: PartTypesInput): ReadonlyMap<string, ShippingPartType> {
  return partTypes instanceof Map ? partTypes : new Map((partTypes as readonly ShippingPartType[]).map((t) => [t.key, t]));
}

function quantityOf(line: ShippingLine): number {
  return Number.isFinite(line.quantity) ? Math.max(0, Math.floor(line.quantity)) : 0;
}

function activeLines(lines: readonly ShippingLine[]): ShippingLine[] {
  return lines.filter((l) => (l.status ?? "active") === "active" && quantityOf(l) > 0);
}

function isPartLine(line: ShippingLine): boolean {
  return (line.item_type ?? "part") === "part";
}

function validBox(box: DefaultBox | null | undefined): box is DefaultBox {
  return !!box && [box.l, box.w, box.h].every((d) => Number.isFinite(d) && d > 0) && Number.isFinite(box.weight_kg) && box.weight_kg >= 0;
}

function cartonOf(units: readonly CartonUnit[], separate: boolean): Carton {
  const items = new Map<string, number>();
  for (const u of units) items.set(u.item_ref, (items.get(u.item_ref) ?? 0) + 1);
  return {
    volume_cm3: round6(units.reduce((s, u) => s + u.volume_cm3, 0)),
    weight_kg: round6(units.reduce((s, u) => s + u.weight_kg, 0)),
    longest_side_cm: units.reduce((m, u) => Math.max(m, u.longest_side_cm), 0),
    separate,
    items: [...items].map(([item_ref, quantity]) => ({ item_ref, quantity })),
    units: [...units],
  };
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

/**
 * كراتين السلة من الكرتون الافتراضي لكل نوع: كرتون واحد من مجموع حجوم وأوزان القطع، وكرتون لكل قطعة
 * من نوع «كرتون مستقل». بنود غير القطع لا تدخل.
 */
export function cartCartons(lines: readonly ShippingLine[], partTypes: PartTypesInput): CartPacking {
  const types = typeMap(partTypes);
  const combined: CartonUnit[] = [];
  const separate: Carton[] = [];
  const missing: string[] = [];
  const unknown: string[] = [];
  for (const line of activeLines(lines).filter(isPartLine)) {
    const type = types.get(line.item_ref);
    if (!type) {
      unknown.push(line.item_ref);
      continue;
    }
    if (!validBox(type.default_box)) {
      missing.push(line.item_ref);
      continue;
    }
    const { l, w, h, weight_kg } = type.default_box;
    const unit: CartonUnit = { item_ref: line.item_ref, volume_cm3: l * w * h, weight_kg, longest_side_cm: Math.max(l, w, h) };
    for (let i = 0; i < quantityOf(line); i++) {
      if (type.separate_carton) separate.push(cartonOf([unit], true));
      else combined.push(unit);
    }
  }
  const cartons = combined.length > 0 ? [cartonOf(combined, false), ...separate] : separate;
  return { cartons, missing_box: unique(missing), unknown: unique(unknown) };
}

export interface Parcel extends Carton {
  chargeable_kg: number;
  /** قطعة واحدة كرتونها فوق الحد: مسارها نقل المدن */
  oversize: boolean;
}

export interface ParcelOptions {
  divisor?: number;
  step?: number | null;
}

/**
 * طرود لا يتجاوز وزن كل منها المحتسب الحد (30 كجم افتراضياً): الكرتون المجمّع فوق الحد يُقسم بأول
 * ملاءمة تنازلية على قطعه، والكرتون المستقل أو القطعة الواحدة فوق الحد تبقى طرداً oversize.
 */
export function planParcels(cartons: readonly Carton[], maxKg: number = 30, options: ParcelOptions = {}): Parcel[] {
  const divisor = options.divisor ?? DEFAULT_SHIPPING_SETTINGS.volumetric_divisor;
  const step = options.step === undefined ? DEFAULT_SHIPPING_SETTINGS.weight_rounding_kg : options.step;
  const charge = (units: readonly CartonUnit[]) =>
    cartonChargeableKg({ weight_kg: units.reduce((s, u) => s + u.weight_kg, 0), volume_cm3: units.reduce((s, u) => s + u.volume_cm3, 0) }, divisor, step);
  const toParcel = (carton: Carton, chargeable: number): Parcel => ({ ...carton, chargeable_kg: chargeable, oversize: chargeable > maxKg });

  const parcels: Parcel[] = [];
  for (const carton of cartons) {
    const whole = cartonChargeableKg(carton, divisor, step);
    if (whole <= maxKg || carton.separate || carton.units.length <= 1) {
      parcels.push(toParcel(carton, whole));
      continue;
    }
    const sorted = [...carton.units].sort((a, b) => charge([b]) - charge([a]) || (a.item_ref < b.item_ref ? -1 : a.item_ref > b.item_ref ? 1 : 0));
    const bins: CartonUnit[][] = [];
    for (const unit of sorted) {
      if (charge([unit]) > maxKg) {
        parcels.push(toParcel(cartonOf([unit], false), charge([unit])));
        continue;
      }
      const bin = bins.find((b) => charge([...b, unit]) <= maxKg);
      if (bin) bin.push(unit);
      else bins.push([unit]);
    }
    for (const bin of bins) parcels.push(toParcel(cartonOf(bin, false), charge(bin)));
  }
  return parcels;
}

/* ───────────── الشرائح ───────────── */

/**
 * شريحة المنطقة والمسار للوزن: أصغر حد أعلى يغطي الوزن. شريحة effective_from بعد تاريخ at لا تسري،
 * وعند تكرار الحد نفسه يغلب الأحدث سرياناً. بلا at تُهمل التواريخ ويغلب الأحدث.
 */
export function findRate(rates: readonly ShippingRate[], zoneId: string, lane: ShippingLane, weightKg: number, at?: Instant | null): ShippingRate | null {
  const day = at == null ? null : riyadhDate(at);
  const byMax = new Map<number, ShippingRate>();
  for (const r of rates) {
    if (r.fee_zone_id !== zoneId || r.lane !== lane) continue;
    if (day !== null && r.effective_from && r.effective_from > day) continue;
    const max = round6(Number(r.max_weight_kg));
    if (!Number.isFinite(max)) continue;
    const prev = byMax.get(max);
    if (!prev || (r.effective_from ?? "") > (prev.effective_from ?? "")) byMax.set(max, r);
  }
  const weight = round6(weightKg);
  const hit = [...byMax.entries()].sort((a, b) => a[0] - b[0]).find(([max]) => weight <= max);
  return hit ? hit[1] : null;
}

/* ───────────── أهلية الشحن والعرض ───────────── */

export type BlockedItemReason = "not_shippable" | "unknown_part" | "centre_only" | "carrier_approval" | "missing_box";

export interface BlockedItem {
  item_ref: string;
  name: string | null;
  reason: BlockedItemReason;
}

/** ترتيب أسباب المنع في الرسالة: الأوضح للعميل أولاً */
const BLOCK_ORDER: readonly BlockedItemReason[] = ["centre_only", "not_shippable", "carrier_approval", "missing_box", "unknown_part"];

/**
 * البنود التي تمنع التوصيل: غير القطع (طقم مفاتيح وغيره في المركز)، والنوع «المركز فقط» (البطارية
 * والإيرباق)، والنوع المنتظر موافقة الناقل الكتابية، والنوع بلا كرتون افتراضي.
 */
export function shippingBlockers(lines: readonly ShippingLine[], partTypes: PartTypesInput): BlockedItem[] {
  const types = typeMap(partTypes);
  const blocked: BlockedItem[] = [];
  const seen = new Set<string>();
  for (const line of activeLines(lines)) {
    const key = `${line.item_type ?? "part"}|${line.item_ref}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!isPartLine(line)) {
      blocked.push({ item_ref: line.item_ref, name: null, reason: "not_shippable" });
      continue;
    }
    const type = types.get(line.item_ref);
    if (!type) blocked.push({ item_ref: line.item_ref, name: null, reason: "unknown_part" });
    else if (type.ship_policy === "centre_only") blocked.push({ item_ref: line.item_ref, name: type.name ?? null, reason: "centre_only" });
    else if (type.carrier_approval_required) blocked.push({ item_ref: line.item_ref, name: type.name ?? null, reason: "carrier_approval" });
    else if (!validBox(type.default_box)) blocked.push({ item_ref: line.item_ref, name: type.name ?? null, reason: "missing_box" });
  }
  return blocked.sort((a, b) => BLOCK_ORDER.indexOf(a.reason) - BLOCK_ORDER.indexOf(b.reason));
}

function quoted(names: readonly string[]): string {
  const q = names.map((n) => `«${n}»`);
  if (q.length <= 1) return q.join("");
  return `${q.slice(0, -1).join("، ")} و${q[q.length - 1]}`;
}

const PICK_INSTEAD = "اختر الاستلام من المركز أو التركيب عندنا.";

/** سبب منع التوصيل كما يراه العميل */
export function blockedItemsMessage(items: readonly BlockedItem[]): string | null {
  if (items.length === 0) return null;
  const first = items[0].reason;
  const names = items.filter((i) => i.reason === first).map((i) => i.name ?? i.item_ref);
  switch (first) {
    case "centre_only":
      return `${names.length > 1 ? "القطع" : "القطعة"} ${quoted(names)} تُسلَّم في المركز فقط ولا تُشحن. ${PICK_INSTEAD}`;
    case "not_shippable":
      return `فيه بند يُنفَّذ في المركز فقط ولا يُشحن. ${PICK_INSTEAD}`;
    case "carrier_approval":
    case "missing_box":
      return `ما نقدر نشحن ${quoted(names)} حالياً. ${PICK_INSTEAD}`;
    case "unknown_part":
      return `فيه قطعة ما نقدر نحسب شحنها حالياً. ${PICK_INSTEAD}`;
  }
}

export type ShippingQuoteStatus = "ok" | "needs_quote" | "blocked";
export type ShippingBlockReason = "delivery_disabled" | "city_unknown" | "city_inactive" | "empty" | BlockedItemReason;
export type ShippingQuoteReason = ShippingBlockReason | "no_zone" | "no_rate" | "freight_quote";

export const SHIPPING_QUOTE_TEXT: Readonly<Record<"delivery_disabled" | "city_unknown" | "city_inactive" | "empty" | "needs_quote", string>> = {
  delivery_disabled: `التوصيل للمدن متوقف حالياً. ${PICK_INSTEAD}`,
  city_unknown: "اختر مدينتك من القائمة.",
  city_inactive: `التوصيل لهذي المدينة غير متاح حالياً. ${PICK_INSTEAD}`,
  empty: "ما فيه قطع للتوصيل.",
  needs_quote: "رسوم الشحن بعد التأكيد.",
};

export interface FeeBasisParcel {
  chargeable_kg: number;
  actual_kg: number;
  volume_cm3: number;
  oversize: boolean;
  /** رسم الطرد من شريحته (مسار الطرود)، أو null */
  fee: number | null;
  rate_max_kg: number | null;
  items: CartonItem[];
}

/** أساس الرسوم المحفوظ في requests.fee_basis ونسخة الاعتماد */
export interface FeeBasis {
  city_id: string;
  zone_id: string | null;
  zone_name: string | null;
  lane: ShippingLane;
  divisor: number;
  step_kg: number;
  max_parcel_kg: number;
  /** مجموع الوزن المحتسب (للطرود) أو وزن الشحنة كلها (نقل المدن) */
  chargeable_kg: number;
  /** شريحة نقل المدن المستعملة */
  rate_max_kg: number | null;
  parcels: FeeBasisParcel[];
  /** فيه نوع بخدمة برية (الدينمو والسلف): أيامها في الوعد */
  ground_only: boolean;
  free_shipping: boolean;
  /** تاريخ سريان الشرائح المستعمل، أو null */
  rate_date: string | null;
}

export interface ShippingQuoteInput {
  items: readonly ShippingLine[];
  partTypes: PartTypesInput;
  city: ShippingCity | null | undefined;
  zones?: readonly FeeZone[] | null;
  tiers: readonly ShippingRate[];
  settings: ShippingSettings;
  /** مجموع البنود لحد الشحن المجاني */
  items_subtotal?: number | null;
  /** لحظة التسعير لتواريخ سريان الشرائح */
  at?: Instant | null;
}

export interface ShippingQuote {
  status: ShippingQuoteStatus;
  /** بالهللة: رقم واحد للطلب، أو null («بعد التأكيد» أو ممنوع) */
  fee: number | null;
  basis: FeeBasis | null;
  reason: ShippingQuoteReason | null;
  /** نص للعميل، أو null */
  message: string | null;
  blocked_items: BlockedItem[];
}

function blocked(reason: ShippingBlockReason, message: string | null, items: BlockedItem[] = []): ShippingQuote {
  return { status: "blocked", fee: null, basis: null, reason, message, blocked_items: items };
}

function basisParcel(p: { chargeable_kg: number; weight_kg: number; volume_cm3: number; oversize: boolean; items: CartonItem[] }, fee: number | null, rateMax: number | null): FeeBasisParcel {
  return { chargeable_kg: p.chargeable_kg, actual_kg: p.weight_kg, volume_cm3: p.volume_cm3, oversize: p.oversize, fee, rate_max_kg: rateMax, items: p.items };
}

/**
 * رسوم الشحن للطلب كله. ممنوع: الإعداد مطفأ، أو المدينة غير مفعلة، أو بند لا يُشحن. «بعد التأكيد»:
 * المدينة بلا منطقة، أو الوزن بلا شريحة، أو نقل مدن بلا شريحة. وإلا رقم واحد مع أساسه.
 */
export function shippingQuote(input: ShippingQuoteInput): ShippingQuote {
  const { settings } = input;
  if (!settings.city_delivery_enabled) return blocked("delivery_disabled", SHIPPING_QUOTE_TEXT.delivery_disabled);
  const city = input.city;
  if (!city) return blocked("city_unknown", SHIPPING_QUOTE_TEXT.city_unknown);
  if (!city.active) return blocked("city_inactive", SHIPPING_QUOTE_TEXT.city_inactive);
  const lines = activeLines(input.items);
  if (lines.length === 0) return blocked("empty", SHIPPING_QUOTE_TEXT.empty);
  const blockers = shippingBlockers(lines, input.partTypes);
  if (blockers.length > 0) return blocked(blockers[0].reason, blockedItemsMessage(blockers), blockers);

  const types = typeMap(input.partTypes);
  const divisor = settings.volumetric_divisor;
  const step = settings.weight_rounding_kg;
  const maxKg = settings.max_parcel_kg;
  const { cartons } = cartCartons(lines, types);
  const parcels = planParcels(cartons, maxKg, { divisor, step });
  const policies = lines.map((l) => types.get(l.item_ref)?.ship_policy);
  const maxSide = settings.max_parcel_side_cm;
  const tooLong = maxSide != null && maxSide > 0 && cartons.some((c) => c.units.some((u) => u.longest_side_cm > maxSide));
  const lane: ShippingLane = policies.includes("freight") || parcels.some((p) => p.oversize) || tooLong ? "freight" : "parcel";

  const zoneId = city.fee_zone_id;
  const zoneName = zoneId ? (input.zones?.find((z) => z.id === zoneId)?.name ?? null) : null;
  const rateDate = input.at == null ? null : riyadhDate(input.at);
  const base = {
    city_id: city.id,
    zone_id: zoneId,
    zone_name: zoneName,
    lane,
    divisor,
    step_kg: step,
    max_parcel_kg: maxKg,
    ground_only: policies.includes("ground_only"),
    rate_date: rateDate,
  };
  const needsQuote = (reason: ShippingQuoteReason, basis: FeeBasis): ShippingQuote => ({
    status: "needs_quote",
    fee: null,
    basis,
    reason,
    message: SHIPPING_QUOTE_TEXT.needs_quote,
    blocked_items: [],
  });

  if (lane === "freight") {
    // شحنة نقل مدن واحدة بكل الكراتين: وزنها المحتسب من مجموعها
    const all = cartons.flatMap((c) => c.units);
    const chargeable = cartonChargeableKg(
      { weight_kg: all.reduce((s, u) => s + u.weight_kg, 0), volume_cm3: all.reduce((s, u) => s + u.volume_cm3, 0) },
      divisor,
      step,
    );
    const cartonParcels = cartons.map((c) => {
      const ch = cartonChargeableKg(c, divisor, step);
      return basisParcel({ ...c, chargeable_kg: ch, oversize: ch > maxKg }, null, null);
    });
    const rate = zoneId ? findRate(input.tiers, zoneId, "freight", chargeable, input.at) : null;
    const basis: FeeBasis = { ...base, chargeable_kg: chargeable, rate_max_kg: rate ? Number(rate.max_weight_kg) : null, parcels: cartonParcels, free_shipping: false };
    if (!zoneId) return needsQuote("no_zone", basis);
    if (!rate) return needsQuote("freight_quote", basis);
    return { status: "ok", fee: rate.fee, basis, reason: null, message: null, blocked_items: [] };
  }

  const total = round6(parcels.reduce((s, p) => s + p.chargeable_kg, 0));
  const threshold = settings.free_shipping_threshold;
  if (threshold != null && input.items_subtotal != null && input.items_subtotal >= threshold) {
    const basis: FeeBasis = { ...base, chargeable_kg: total, rate_max_kg: null, parcels: parcels.map((p) => basisParcel(p, null, null)), free_shipping: true };
    return { status: "ok", fee: 0, basis, reason: null, message: null, blocked_items: [] };
  }
  const priced = parcels.map((p) => {
    const rate = zoneId ? findRate(input.tiers, zoneId, "parcel", p.chargeable_kg, input.at) : null;
    return basisParcel(p, rate ? rate.fee : null, rate ? Number(rate.max_weight_kg) : null);
  });
  const basis: FeeBasis = { ...base, chargeable_kg: total, rate_max_kg: null, parcels: priced, free_shipping: false };
  if (!zoneId) return needsQuote("no_zone", basis);
  if (priced.some((p) => p.fee === null)) return needsQuote("no_rate", basis);
  return { status: "ok", fee: priced.reduce((s, p) => s + (p.fee ?? 0), 0), basis, reason: null, message: null, blocked_items: [] };
}

/* ───────────── طريقة الاستلام ورقم الهيكل ───────────── */

export interface FulfillmentSettings {
  city_delivery_enabled: boolean;
  local_delivery_enabled?: boolean | null;
}

export interface FulfillmentOption {
  key: Fulfillment;
  /** يظهر الخيار أصلاً: التوصيل يختفي مع إطفاء إعداده */
  visible: boolean;
  available: boolean;
  /** سبب عدم الإتاحة للعميل، أو null */
  reason: string | null;
}

/**
 * طرق الاستلام للطلب كله بترتيب الإتمام: تركيب في المركز، استلام من المركز، توصيل لمدينتك، توصيل داخل
 * حائل. القطعة غير القابلة للشحن تمنع التوصيل ويظهر سببها ويبقى الاستلام والتركيب.
 */
export function fulfillmentOptions(input: { items: readonly ShippingLine[]; partTypes: PartTypesInput; settings: FulfillmentSettings }): FulfillmentOption[] {
  const blockers = shippingBlockers(input.items, input.partTypes);
  const localBlockers = blockers.filter((b) => b.reason === "centre_only" || b.reason === "not_shippable" || b.reason === "unknown_part");
  const ship = !!input.settings.city_delivery_enabled;
  const local = !!input.settings.local_delivery_enabled;
  return [
    { key: "fit", visible: true, available: true, reason: null },
    { key: "pickup", visible: true, available: true, reason: null },
    { key: "ship", visible: ship, available: ship && blockers.length === 0, reason: ship ? blockedItemsMessage(blockers) : null },
    { key: "local", visible: local, available: local && localBlockers.length === 0, reason: local ? blockedItemsMessage(localBlockers) : null },
  ];
}

/** رقم الهيكل مطلوب للتوصيل حسب الإعداد (افتراضياً مفعّل)، إلا إذا كانت كل القطع من الأنواع المعفاة */
export function needsVin(input: {
  fulfillment: Fulfillment | null | undefined;
  items: readonly ShippingLine[];
  partTypes: PartTypesInput;
  settings: { vin_required_for_delivery?: boolean | null };
}): boolean {
  if (input.fulfillment !== "ship" && input.fulfillment !== "local") return false;
  if (!(input.settings.vin_required_for_delivery ?? true)) return false;
  const types = typeMap(input.partTypes);
  return activeLines(input.items)
    .filter(isPartLine)
    .some((l) => !types.get(l.item_ref)?.vin_exempt);
}

export type OrderDataGap = "vin" | "address";

/**
 * ما ينقص الطلب فيضعه «بانتظار بيانات منك» ويوقف عدّاد الرد: رقم الهيكل المطلوب (وصورة الاستمارة
 * بديله)، وعنوان التوصيل الكامل.
 */
export function orderDataGaps(input: {
  fulfillment: Fulfillment | null | undefined;
  needs_vin: boolean;
  vin?: string | null;
  istimara_media_id?: string | null;
  address?: AddressFields | null;
}): OrderDataGap[] {
  const gaps: OrderDataGap[] = [];
  const vin = (input.vin ?? "").replace(/\s+/g, "").toUpperCase();
  if (input.needs_vin && !isCompleteVin(vin) && !input.istimara_media_id) gaps.push("vin");
  if ((input.fulfillment === "ship" || input.fulfillment === "local") && addressGaps(input.address).length > 0) gaps.push("address");
  return gaps;
}

/* ───────────── الكرتون الفعلي عند التغليف ───────────── */

/** أعمدة shipment_packages */
export interface PackageMeasure {
  length_cm: number;
  width_cm: number;
  height_cm: number;
  weight_g: number;
}

export function kgToGrams(kg: number): number {
  return Math.round(kg * 1000);
}

/** الوزن المحتسب لكرتون فعلي بأبعاده ووزنه الموزون */
export function packageChargeableKg(pkg: PackageMeasure, divisor: number, step: number | null | undefined): number {
  return cartonChargeableKg({ l: pkg.length_cm, w: pkg.width_cm, h: pkg.height_cm, weight_kg: pkg.weight_g / 1000 }, divisor, step);
}

/**
 * مسار الكرتون عند التغليف بحدّي الناقل من بطاقته (الملحق ب 10.7): الوزن كما يقيسه (بمعامله وخطوته إن
 * عُرفا، وإلا الفعلي) وأطول ضلع. ما يتجاوز أحدهما نقل مدن.
 */
export function packageLane(
  pkg: PackageMeasure,
  limits: { max_weight_kg?: number | null; max_side_cm?: number | null; divisor?: number | null; step?: number | null },
): ShippingLane {
  const weight = limits.divisor ? packageChargeableKg(pkg, limits.divisor, limits.step) : pkg.weight_g / 1000;
  if (limits.max_weight_kg != null && weight > limits.max_weight_kg) return "freight";
  if (limits.max_side_cm != null && Math.max(pkg.length_cm, pkg.width_cm, pkg.height_cm) > limits.max_side_cm) return "freight";
  return "parcel";
}
