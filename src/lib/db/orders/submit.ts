import "server-only";
/**
 * السلة في الحساب وإرسال طلب القطع (برومت v3.0 §4.3 و§4.4، ومواصفة الشحن 5.2 مع الملحقين أ وب) — كود
 * واحد فوق المنفّذ بجلسة العميل نفسه (RLS: سلته وعناوينه وطلباته فقط):
 * - loadOrderTables(): الجداول العامة لبنود السلة (أنواعها وأهلية شحنها وأسعارها والمدن والمناطق
 *   والشرائح ومدد الشحن والإعدادات)، يحسب منها المتصفح المعاينة بـ buildOrderPreview.
 * - readAccountCart / saveAccountCart / mergeAccountCart: جدول carts، والدمج عند الدخول.
 * - placeOrder(): عنوان التوصيل في addresses، ثم submit_order — القاعدة تعيد حساب كل سعر والرسوم،
 *   وترفض التوصيل الممنوع أو المطفأ، وتضع «بانتظار بيانات منك» إن نقص رقم الهيكل، ونفس معرّف الإرسال
 *   يرجع الطلب نفسه. ثم تُحذف البنود المرسلة من سلة الحساب.
 */
import { DEFAULT_PROMISE_SETTINGS } from "@/lib/default-promise-settings";
import type { PromiseSettings } from "@/lib/promise-engine";
import { getPublicSettings, getShippingTables, listGrades, listPrices, listWarrantyRules } from "@/lib/data";
import { readTable } from "@/lib/db/content";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { publicExecutor } from "@/lib/db/exec";
import { eq, type Executor } from "@/lib/db/exec/types";
import type { AddressesRow, RequestsRow, SubmitOrderPayload } from "@/lib/db/types";
import { ORDER_MESSAGES, ORDER_MESSAGES_CONSENT_TEXT, parseCartItems, type AddressValues, type CheckoutValues } from "@/lib/validation/order";
import { cartLineKey, cartTitle, mergeCarts, normalizeCart, orderVehicle, removeCartKeys, sameCart, toCartItem, type CartItem, type CartLine } from "./cart";
import { buildOrderPreview, FULFILLMENT_LABEL, LINE_STATE_TEXT, type OrderCity, type OrderPartType, type OrderPreview, type OrderTables } from "./preview";

/** مدينة المركز في جدول cities — عنوان التوصيل داخل حائل يُحفظ بها */
export const CENTRE_CITY_ID = "hail";

const PART_COLUMNS = ["key", "name", "category_key", "published", "default_box", "ship_policy", "separate_carton", "carrier_approval_required", "vin_exempt"] as const;

/** توفر مخزون حائل لقطع السلة وجوداتها (part_hail_stock): خريطة «القطعة|الجودة»، وفارغة إن تعذّرت */
async function readHailStock(items: readonly CartItem[]): Promise<Record<string, boolean>> {
  const keys = [...new Map(items.filter((i) => i.grade).map((i) => [`${i.item_ref}|${i.grade}`, { part: i.item_ref, grade: i.grade }])).values()];
  if (keys.length === 0) return {};
  try {
    return (await publicExecutor().rpc("part_hail_stock", { p_keys: keys })) ?? {};
  } catch (error) {
    console.error("[cart] تعذّرت قراءة توفر مخزون حائل", toDbError(error).code);
    return {};
  }
}

/** الجداول العامة التي تُحسب منها معاينة السلة والإتمام — لبنود السلة فقط، بلا تكلفة ولا مخزون */
export async function loadOrderTables(items: readonly CartItem[]): Promise<OrderTables> {
  const refs = [...new Set(items.map((i) => i.item_ref))];
  const generations = new Set(items.map((i) => i.vehicle?.generation_id).filter((g): g is string => !!g));
  const [types, grades, prices, rules, settings, shipping] = await Promise.all([
    readTable("part_types", { columns: PART_COLUMNS, filters: [eq("published", true)] }),
    listGrades(),
    // قراءة لكل قطعة بنفس مواصفة صفحتها، فتتشاركان التخزين المؤقت الموسوم ولا يتكاثر بعدد السلال
    Promise.all(refs.map((ref) => listPrices({ item_type: "part", item_refs: [ref] }))).then((rows) =>
      rows.flat().filter((r) => r.generation_id === null || generations.has(r.generation_id)),
    ),
    listWarrantyRules(),
    getPublicSettings(),
    getShippingTables(),
  ]);
  const promise: PromiseSettings = { ...DEFAULT_PROMISE_SETTINGS, ...(settings.promise ?? {}) };
  const wanted = new Set(refs);
  const partTypes: OrderPartType[] = types
    .filter((t) => wanted.has(t.key))
    .map((t) => ({
      key: t.key,
      name: t.name,
      category_key: t.category_key,
      default_box: t.default_box,
      ship_policy: t.ship_policy,
      separate_carton: t.separate_carton,
      carrier_approval_required: t.carrier_approval_required,
      vin_exempt: t.vin_exempt,
    }));
  const categories = new Set(partTypes.map((t) => t.category_key));
  const cities: OrderCity[] = shipping.cities
    .filter((c) => c.active)
    .map((c) => ({
      id: c.id,
      name_ar: c.name_ar,
      region: c.region,
      kind: c.kind,
      fee_zone_id: c.fee_zone_id,
      delivery_method: (c.delivery_method ?? {}) as Record<string, string>,
      active: c.active,
    }));
  const cityIds = new Set(cities.map((c) => c.id));
  const zoneIds = new Set(cities.map((c) => c.fee_zone_id).filter((z): z is string => !!z));
  return {
    partTypes,
    grades: grades.map((g) => ({ key: g.key, name: g.name })),
    prices,
    warrantyRules: rules.filter((r) => categories.has(r.category_key)).map((r) => ({ category_key: r.category_key, grade_key: r.grade_key, months: r.months })),
    cities,
    zones: shipping.zones.filter((z) => zoneIds.has(z.id)).map((z) => ({ id: z.id, name: z.name })),
    rates: shipping.rates.filter((r) => zoneIds.has(r.fee_zone_id)).map((r) => ({ ...r, max_weight_kg: Number(r.max_weight_kg) })),
    lanes: shipping.lanes.filter((l) => cityIds.has(l.city_id)),
    origins: shipping.origins.map((o) => ({ id: o.id, name: o.name, city: o.city })),
    settings: {
      show_prices: settings.show_prices,
      city_delivery_enabled: settings.city_delivery_enabled,
      local_delivery_enabled: settings.local_delivery_enabled,
      vin_required_for_delivery: settings.vin_required_for_delivery,
      volumetric_divisor: settings.volumetric_divisor,
      weight_rounding_kg: settings.weight_rounding_kg,
      max_parcel_kg: settings.max_parcel_kg,
      free_shipping_threshold: settings.free_shipping_threshold,
      seasons: (settings.seasons ?? []).map((s) => ({
        from: s.from,
        to: s.to,
        ...(s.extra_days ? { extra_days: s.extra_days } : {}),
        ...(s.paused_cities ? { paused_cities: s.paused_cities } : {}),
        ...(s.note ? { note: s.note } : {}),
      })),
    },
    // أيام التوريد من إعداد promise في القاعدة، وغيابه يرجع إلى القيم الافتراضية
    supply: { min: promise.supplyMinDays, max: promise.supplyMaxDays },
    // مخزون حائل: متوفر أو لا فقط من الدالة العامة، والغائب أو الفاشل «غير معروف» فيبقى المصدر محايداً
    hailStock: await readHailStock(items),
  };
}

/** بنود السلة بأسماء قطعها وجوداتها كما تُعرض على الجهاز قبل وصول الجداول */
export function namedLines(items: readonly CartItem[], tables: Pick<OrderTables, "partTypes" | "grades">): CartLine[] {
  const names = new Map(tables.partTypes.map((t) => [t.key, t.name]));
  const grades = new Map(tables.grades.map((g) => [g.key, g.name]));
  return items.map((item) => ({
    ...toCartItem(item),
    ...(names.has(item.item_ref) ? { name: names.get(item.item_ref) } : {}),
    ...(item.grade && grades.has(item.grade) ? { grade_name: grades.get(item.grade) } : {}),
  }));
}

/* ───────────── سلة الحساب (جدول carts) ───────────── */

export async function readAccountCart(db: Executor, customerId: string): Promise<CartItem[]> {
  const row = await db.selectOne("carts", { columns: ["items"], filters: [eq("customer_id", customerId)] });
  return parseCartItems(row?.items ?? []);
}

/** يكتب سلة الحساب كما هي (بعد تنظيفها): البند غير الصالح يُترك، والمكرر يُجمع */
export async function saveAccountCart(db: Executor, customerId: string, items: readonly CartItem[]): Promise<CartItem[]> {
  const clean = normalizeCart(items.map(toCartItem));
  await db.upsert("carts", [{ customer_id: customerId, items: clean }], "customer_id");
  return clean;
}

/**
 * الدمج عند الدخول: بنود الحساب ثم بنود الضيف الجديدة، والمشترك بالكمية الأكبر — فإعادة الدمج لا تضاعف
 * شيئاً. يكتب فقط حين يتغير شيء.
 */
export async function mergeAccountCart(db: Executor, customerId: string, guest: readonly CartItem[]): Promise<CartItem[]> {
  const account = await readAccountCart(db, customerId);
  const merged = mergeCarts(account, guest);
  if (!sameCart(account, merged)) await saveAccountCart(db, customerId, merged);
  return merged;
}

/** بعد إرسال الطلب: بنوده تخرج من سلة الحساب ويبقى غيرها */
export async function removeOrderedItems(db: Executor, customerId: string, ordered: readonly CartItem[]): Promise<void> {
  const account = await readAccountCart(db, customerId);
  if (account.length === 0) return;
  const rest = removeCartKeys(account, ordered.map(cartLineKey));
  if (rest.length !== account.length) await saveAccountCart(db, customerId, rest);
}

/* ───────────── العنوان ───────────── */

function sameAddress(row: AddressesRow, a: AddressValues): boolean {
  return (
    row.recipient_name === a.recipient_name &&
    row.recipient_phone === a.recipient_phone &&
    (row.district ?? "") === a.district &&
    (row.short_address ?? "") === a.short_address &&
    (row.street ?? null) === a.street &&
    (row.building_number ?? null) === a.building_number &&
    (row.additional_number ?? null) === a.additional_number &&
    (row.postal_code ?? null) === a.postal_code &&
    (row.notes ?? null) === a.notes
  );
}

/** عنوان العميل في المدينة: الموجود بنفس الحقول يُعاد استعماله، وإلا عنوان جديد (وأول عنوان افتراضي) */
export async function ensureAddress(db: Executor, customerId: string, cityId: string, address: AddressValues): Promise<string> {
  const rows = await db.select("addresses", {
    filters: [eq("customer_id", customerId), eq("city_id", cityId), eq("short_address", address.short_address)],
    order: [{ column: "created_at", ascending: false }],
    limit: 20,
  });
  const same = rows.find((r) => sameAddress(r, address));
  if (same) return same.id;
  const first = (await db.count("addresses", [eq("customer_id", customerId)])) === 0;
  const [row] = await db.insert("addresses", {
    customer_id: customerId,
    city_id: cityId,
    recipient_name: address.recipient_name,
    recipient_phone: address.recipient_phone,
    district: address.district,
    short_address: address.short_address,
    street: address.street,
    building_number: address.building_number,
    additional_number: address.additional_number,
    postal_code: address.postal_code,
    notes: address.notes,
    is_default: first,
  });
  return row.id;
}

/** عناوين العميل المحفوظة («عناويني») بالأحدث أولاً */
export async function listAddresses(db: Executor, customerId: string): Promise<AddressesRow[]> {
  return db.select("addresses", {
    filters: [eq("customer_id", customerId)],
    order: [
      { column: "is_default", ascending: false },
      { column: "created_at", ascending: false },
    ],
    limit: 20,
  });
}

/* ───────────── الإرسال ───────────── */

export type PlaceOrderResult =
  | { ok: true; request: RequestsRow; preview: OrderPreview | null }
  | {
      ok: false;
      /** رسالة القاعدة (DbErrorMessage) أو سبب التحقق */
      code: string;
      message: string;
      /** الحقل الذي يخصه الخطأ إن عُرف: fulfillment أو city_id أو items … */
      field: string | null;
    };

export interface PlaceOrderContext {
  db: Executor;
  customer: { id: string; name: string | null };
  /** لحظة الإرسال (للاختبارات) */
  at?: Date;
}

function fail(code: string, message: string, field: string | null = null): PlaceOrderResult {
  return { ok: false, code, message, field };
}

/** مدخل submit_order من مدخل الإتمام — السعر والرسوم لا يُرسلان: القاعدة تعيد حسابهما */
export function buildOrderPayload(input: CheckoutValues, extra: { customerName: string | null; addressId: string | null; preview: OrderPreview }): SubmitOrderPayload {
  const { preview } = extra;
  const names = preview.orderable.map((l) => l.name);
  const vehicle = orderVehicle(input.items);
  const details = [{ label: "طريقة الاستلام", value: preview.city ? `${FULFILLMENT_LABEL.ship}: ${preview.city.name_ar}` : FULFILLMENT_LABEL[input.fulfillment] }];
  if (preview.promise) details.push({ label: "الوعد", value: preview.promise.text });
  if (preview.promise?.delivery_text) details.push({ label: "طريقة التسليم", value: preview.promise.delivery_text });
  return {
    idempotency_key: input.idempotency_key,
    kind: "part",
    ...(extra.customerName ? { customer_name: extra.customerName } : {}),
    ...(vehicle ? { vehicle: { vehicle_slug: vehicle.vehicle_slug, generation_id: vehicle.generation_id, label: vehicle.label } } : {}),
    service_key: input.items[0].item_ref,
    service_label: cartTitle(names),
    slot_date: input.slot_date,
    slot_time: input.slot_time,
    notes: input.notes ?? "",
    details,
    items: input.items.map((i) => ({ item_type: "part" as const, item_ref: i.item_ref, grade: i.grade, quantity: i.quantity, vehicle: i.vehicle })),
    fulfillment: input.fulfillment,
    city_id: input.city_id,
    address_id: extra.addressId,
    vin: input.vin,
    istimara_media_id: input.istimara_media_id ?? null,
    // التسويق خانة منفصلة: تُرسل حين يحددها العميل فقط، فتركها فارغة لا يلغي موافقة سابقة
    consent: { order_messages: true, text: ORDER_MESSAGES_CONSENT_TEXT, ...(input.marketing ? { marketing: true } : {}) },
    promise_days_min: preview.promise?.range?.min ?? null,
    promise_days_max: preview.promise?.range?.max ?? null,
  };
}

/**
 * يرسل طلب القطع. قبل القاعدة فحص بالجداول نفسها لرسالة أوضح (اسم القطعة وسبب منع التوصيل)، والحكم
 * الأخير للقاعدة. نفس معرّف الإرسال يرجع الطلب نفسه بلا عنوان جديد ولا طلب ثانٍ.
 */
export async function placeOrder(ctx: PlaceOrderContext, input: CheckoutValues): Promise<PlaceOrderResult> {
  const { db, customer } = ctx;
  try {
    const existing = await db.selectOne("requests", { filters: [eq("idempotency_key", input.idempotency_key)] });
    if (existing) return { ok: true, request: existing, preview: null };

    const tables = await loadOrderTables(input.items);
    const preview = buildOrderPreview(tables, { items: input.items, fulfillment: input.fulfillment, city_id: input.city_id, at: ctx.at ?? new Date() });
    const bad = preview.lines.find((l) => l.state !== "ok");
    if (bad && bad.state !== "ok") return fail(bad.state === "unpublished" ? "unknown_item" : "item_unavailable", `«${bad.name}»: ${LINE_STATE_TEXT[bad.state]}.`, "items");
    const option = preview.options.find((o) => o.key === input.fulfillment);
    if (!option || !option.visible) {
      const code = input.fulfillment === "local" ? "local_delivery_disabled" : "delivery_disabled";
      return fail(code, dbErrorText({ message: code, code: "22023" }), "fulfillment");
    }
    if (!option.available) return fail(preview.shipping.reason ?? "not_shippable", option.reason ?? ORDER_MESSAGES.fulfillment, "fulfillment");
    if (input.fulfillment === "ship") {
      if (!preview.city) return fail("city_inactive", dbErrorText({ message: "city_inactive", code: "22023" }), "city_id");
      if (preview.shipping.state === "blocked") return fail(preview.shipping.reason ?? "not_shippable", preview.shipping.message ?? ORDER_MESSAGES.fulfillment, "city_id");
    }

    let addressId: string | null = null;
    if (input.address && (input.fulfillment === "ship" || input.fulfillment === "local")) {
      addressId = await ensureAddress(db, customer.id, input.fulfillment === "ship" ? (input.city_id ?? CENTRE_CITY_ID) : CENTRE_CITY_ID, input.address);
    }
    const payload = buildOrderPayload(input, { customerName: customer.name, addressId, preview });
    const request = await db.rpc("submit_order", { payload });
    try {
      await removeOrderedItems(db, customer.id, input.items);
    } catch (error) {
      console.warn("[orders] الطلب أُرسل، وتعذّر تحديث سلة الحساب", toDbError(error).code);
    }
    return { ok: true, request, preview };
  } catch (error) {
    const e = toDbError(error);
    if (e.code !== "22023" && e.code !== "PT429") console.error("[orders] تعذّر إرسال طلب القطع", e.code, String(e.dbMessage));
    return fail(String(e.dbMessage), dbErrorText(e));
  }
}
