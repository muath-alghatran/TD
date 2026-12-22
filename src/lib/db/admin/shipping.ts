import "server-only";
/**
 * قراءات قسم الشحن في لوحة التحكم (برومت v3.0 §5.5) بجلسة الموظف عبر المنفّذ (لا تخزين: اللوحة ترى آخر
 * قيمة): قائمة الشحنات وطابور «راجع التتبع اليوم»، وصفحة الشحنة بكراتينها وأحداثها ومطالباتها، وسياق
 * «أنشئ الشحنة»، و«تحتاج تدخل»، والإرجاع، والمخزون (التكلفة من جدولها المستقل: RLS تقصره على القائد
 * فتصل فارغة لغيره)، والمدن والناقلون. الكتابة كلها بدوال القاعدة من src/lib/actions/admin/shipping.ts.
 * الأشكال كائنات بسيطة تمر من مكوّن الخادم إلى مكوّن العميل كما هي.
 */
import { SITE } from "@/data/site";
import { DEFAULT_CALENDAR, type WorkingCalendar } from "@/lib/domain/working-hours";
import { isShipmentStale } from "@/lib/domain/deadlines";
import { eq, inList, type Executor } from "../exec/types";
import type {
  ArrivalChecksRow,
  CarrierClaimsRow,
  CarriersRow,
  CitiesRow,
  CityLanesRow,
  InventoryRow,
  OriginsRow,
  RequestItemsRow,
  RequestsRow,
  ReturnsRow,
  ShipmentEventsRow,
  ShipmentPackagesRow,
  ShipmentsRow,
  SuppliersRow,
} from "../types";

/* ───────────── الإعدادات ───────────── */

export interface ShippingSettings {
  calendar: WorkingCalendar;
  /** أيام العمل بلا حركة قبل أن تُعدّ الشحنة راكدة */
  stale_shipment_days: number | null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export async function loadShippingSettings(db: Executor): Promise<ShippingSettings> {
  const rows = await db.select("settings", {
    columns: ["key", "value"],
    filters: [{ column: "key", op: "in", value: ["hours", "holidays", "seasons", "stale_shipment_days"] }],
  });
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  const hours = byKey.get("hours") as { closed_weekdays?: number[]; periods?: { from: string; to: string }[] } | undefined;
  const calendar: WorkingCalendar =
    hours && Array.isArray(hours.periods)
      ? {
          hours: { closed_weekdays: hours.closed_weekdays ?? SITE.closed_weekdays, periods: hours.periods },
          holidays: (byKey.get("holidays") as WorkingCalendar["holidays"]) ?? [],
          seasons: (byKey.get("seasons") as WorkingCalendar["seasons"]) ?? [],
        }
      : DEFAULT_CALENDAR;
  return { calendar, stale_shipment_days: asNumber(byKey.get("stale_shipment_days")) };
}

/* ───────────── بطاقة الناقل ───────────── */

/** حقول البطاقة كما تُقرأ: غير المعبّأ null */
export interface CarrierCard {
  liability_limit: number | null;
  insurance_percent: number | null;
  claim_days_damage: number | null;
  claim_days_loss: number | null;
  delivery_attempts: number | null;
  hold_days: number | null;
  return_fee: number | null;
  max_weight_kg: number | null;
  max_side_cm: number | null;
  rounding_step_kg: number | null;
  ground_service: boolean | null;
}

export function readCard(card: unknown): CarrierCard {
  const c = (card && typeof card === "object" ? card : {}) as Record<string, unknown>;
  const n = (k: string) => asNumber(c[k]);
  return {
    liability_limit: n("liability_limit"),
    insurance_percent: n("insurance_percent"),
    claim_days_damage: n("claim_days_damage"),
    claim_days_loss: n("claim_days_loss"),
    delivery_attempts: n("delivery_attempts"),
    hold_days: n("hold_days"),
    return_fee: n("return_fee"),
    max_weight_kg: n("max_weight_kg"),
    max_side_cm: n("max_side_cm"),
    rounding_step_kg: n("rounding_step_kg"),
    ground_service: typeof c.ground_service === "boolean" ? c.ground_service : null,
  };
}

/** رابط التتبع من قالب الناقل ورقم التتبع، أو من رابط الشحنة نفسه */
export function trackingLink(shipment: Pick<ShipmentsRow, "tracking_url" | "tracking_number">, template: string | null | undefined): string | null {
  if (shipment.tracking_url) return shipment.tracking_url;
  if (template && shipment.tracking_number) return template.replace("{tracking}", encodeURIComponent(shipment.tracking_number));
  return null;
}

/* ───────────── قائمة الشحنات ───────────── */

export interface ShipmentListRow {
  id: string;
  kind: ShipmentsRow["kind"];
  status: ShipmentsRow["status"];
  order_code: string | null;
  customer_name: string | null;
  city_name: string | null;
  carrier_name: string | null;
  tracking_number: string | null;
  tracking_link: string | null;
  expected_at: string | null;
  last_checked_at: string | null;
  last_movement_at: string;
  created_at: string;
  /** شحنة غير نهائية بلا حركة أيام العمل من الإعدادات */
  stale: boolean;
  /** نقل مدن فات موعد وصوله المتوقع */
  freight_overdue: boolean;
  /** الطلب «تحتاج تدخل» */
  needs_attention: string | null;
}

const FINAL = new Set(["delivered", "returned", "lost"]);

export async function loadShipmentList(db: Executor, now: Date = new Date()): Promise<{ rows: ShipmentListRow[]; settings: ShippingSettings }> {
  const [shipments, settings, carriers] = await Promise.all([
    db.select("shipments", { order: [{ column: "created_at", ascending: false }], limit: 500 }),
    loadShippingSettings(db),
    db.select("carriers", { columns: ["id", "tracking_url_template"] }),
  ]);
  const requestIds = [...new Set(shipments.map((s) => s.request_id).filter((v): v is string => !!v))];
  const requests = requestIds.length
    ? await db.select("requests", { columns: ["id", "code", "customer_name", "city_id", "needs_attention"], filters: [inList("id", requestIds)] })
    : [];
  const cityIds = [...new Set(requests.map((r) => r.city_id).filter((v): v is string => !!v))];
  const cities = cityIds.length ? await db.select("cities", { columns: ["id", "name_ar"], filters: [inList("id", cityIds)] }) : [];
  const reqById = new Map(requests.map((r) => [r.id, r]));
  const cityById = new Map(cities.map((c) => [c.id, c.name_ar]));
  const templateById = new Map(carriers.map((c) => [c.id, c.tracking_url_template]));

  const rows = shipments.map<ShipmentListRow>((s) => {
    const r = s.request_id ? reqById.get(s.request_id) : undefined;
    const lastMovement = s.status_at ?? s.created_at;
    const open = !FINAL.has(s.status);
    return {
      id: s.id,
      kind: s.kind,
      status: s.status,
      order_code: r?.code ?? null,
      customer_name: r?.customer_name ?? null,
      city_name: r?.city_id ? (cityById.get(r.city_id) ?? null) : null,
      carrier_name: s.carrier_name,
      tracking_number: s.tracking_number,
      tracking_link: trackingLink(s, s.carrier_id ? templateById.get(s.carrier_id) : null),
      expected_at: s.expected_at,
      last_checked_at: s.last_checked_at,
      last_movement_at: lastMovement,
      created_at: s.created_at,
      stale: open && isShipmentStale(lastMovement, now, settings.stale_shipment_days, settings.calendar),
      freight_overdue: open && s.lane === "freight" && !!s.expected_at && new Date(s.expected_at).getTime() < now.getTime(),
      needs_attention: r?.needs_attention ?? null,
    };
  });
  return { rows, settings };
}

/* ───────────── صفحة الشحنة ───────────── */

export interface PackageView extends ShipmentPackagesRow {
  /** البنود داخل هذا الكرتون */
  items: { label: string; quantity: number }[];
}

export interface ShipmentDetail {
  shipment: ShipmentsRow;
  tracking_link: string | null;
  request: Pick<RequestsRow, "id" | "code" | "stage" | "customer_id" | "customer_name" | "city_id" | "needs_attention" | "fulfillment" | "origin_id"> | null;
  city_name: string | null;
  carrier: Pick<CarriersRow, "id" | "name" | "kind" | "tracking_url_template"> & { card: CarrierCard } | null;
  packages: PackageView[];
  events: ShipmentEventsRow[];
  claims: CarrierClaimsRow[];
  arrival_checks: ArrivalChecksRow[];
  returns: ReturnsRow[];
  /** تكلفة الشحنة: القائد وحده (RLS)، وغيره null */
  cost: number | null;
  stale: boolean;
  /** أسماء من سجّل الأحداث: معرّف الموظف ← اسمه */
  actors: Record<string, string>;
}

export async function loadShipmentDetail(db: Executor, id: string, now: Date = new Date()): Promise<ShipmentDetail | null> {
  const shipment = await db.selectOne("shipments", { filters: [eq("id", id)] });
  if (!shipment) return null;
  const [packages, shipItems, events, claims, costRow, carrier, settings] = await Promise.all([
    db.select("shipment_packages", { filters: [eq("shipment_id", id)], order: [{ column: "created_at" }, { column: "id" }] }),
    db.select("shipment_items", { filters: [eq("shipment_id", id)] }),
    db.select("shipment_events", { filters: [eq("shipment_id", id)], order: [{ column: "at", ascending: false }, { column: "recorded_at", ascending: false }] }),
    db.select("carrier_claims", { filters: [eq("shipment_id", id)], order: [{ column: "opened_at", ascending: false }] }),
    db.selectOne("shipment_costs", { filters: [eq("shipment_id", id)] }),
    shipment.carrier_id
      ? db.selectOne("carriers", { columns: ["id", "name", "kind", "tracking_url_template", "card"], filters: [eq("id", shipment.carrier_id)] })
      : Promise.resolve(null),
    loadShippingSettings(db),
  ]);
  const itemIds = shipItems.map((i) => i.request_item_id);
  const requestItems: Pick<RequestItemsRow, "id" | "label">[] = itemIds.length
    ? await db.select("request_items", { columns: ["id", "label"], filters: [inList("id", itemIds)] })
    : [];
  const labelById = new Map(requestItems.map((i) => [i.id, i.label]));
  const request = shipment.request_id
    ? await db.selectOne("requests", {
        columns: ["id", "code", "stage", "customer_id", "customer_name", "city_id", "needs_attention", "fulfillment", "origin_id"],
        filters: [eq("id", shipment.request_id)],
      })
    : null;
  const [city, arrival, returns] = await Promise.all([
    request?.city_id ? db.selectOne("cities", { columns: ["id", "name_ar"], filters: [eq("id", request.city_id)] }) : Promise.resolve(null),
    request ? db.select("arrival_checks", { filters: [eq("request_id", request.id)], order: [{ column: "at", ascending: false }] }) : Promise.resolve([]),
    request ? db.select("returns", { filters: [eq("request_id", request.id)], order: [{ column: "created_at", ascending: false }] }) : Promise.resolve([]),
  ]);
  const view: PackageView[] = packages.map((p) => ({
    ...p,
    items: shipItems
      .filter((i) => i.package_id === p.id)
      .map((i) => ({ label: labelById.get(i.request_item_id) ?? "بند", quantity: i.quantity })),
  }));
  const open = !FINAL.has(shipment.status);
  const actorIds = [...new Set(events.map((e) => e.actor).filter((v): v is string => !!v))];
  const staffRows = actorIds.length ? await db.select("staff", { columns: ["id", "display_name"], filters: [inList("id", actorIds)] }) : [];
  return {
    actors: Object.fromEntries(staffRows.map((s) => [s.id, s.display_name])),
    shipment,
    tracking_link: trackingLink(shipment, carrier?.tracking_url_template),
    request,
    city_name: city?.name_ar ?? null,
    carrier: carrier ? { id: carrier.id, name: carrier.name, kind: carrier.kind, tracking_url_template: carrier.tracking_url_template, card: readCard(carrier.card) } : null,
    packages: view,
    events,
    claims,
    arrival_checks: arrival,
    returns,
    cost: costRow?.cost ?? null,
    stale: open && isShipmentStale(shipment.status_at ?? shipment.created_at, now, settings.stale_shipment_days, settings.calendar),
  };
}

/* ───────────── «أنشئ الشحنة» ───────────── */

export interface NewShipmentContext {
  order: { id: string; code: string; stage: RequestsRow["stage"]; customer_name: string; city_name: string | null; origin_id: string | null; fulfillment: RequestsRow["fulfillment"] };
  items: { id: string; label: string; quantity: number; part_key: string | null }[];
  carriers: { id: string; name: string; kind: CarriersRow["kind"]; liability_limit: number | null; max_weight_kg: number | null; max_side_cm: number | null; divisor: number | null }[];
  origins: { id: string; name: string }[];
  /** شحنة العميل القائمة للطلب إن وُجدت (شحنة واحدة لطلب العميل من مصدره الواحد) */
  existing_shipment_id: string | null;
  /** السبب الذي يمنع الإنشاء الآن، أو null */
  blocked: string | null;
}

export async function loadNewShipmentContext(db: Executor, orderCode: string): Promise<NewShipmentContext | null> {
  const order = await db.selectOne("requests", {
    columns: ["id", "code", "stage", "kind", "fulfillment", "customer_name", "city_id", "origin_id"],
    filters: [eq("code", orderCode.trim().toUpperCase())],
  });
  if (!order) return null;
  const [items, carriers, origins, existing, city] = await Promise.all([
    db.select("request_items", { filters: [eq("request_id", order.id), eq("status", "active"), eq("item_type", "part")], order: [{ column: "sort" }] }),
    db.select("carriers", { order: [{ column: "name" }] }),
    db.select("origins", { columns: ["id", "name"], order: [{ column: "sort" }] }),
    db.selectOne("shipments", { columns: ["id"], filters: [eq("request_id", order.id), eq("kind", "customer")] }),
    order.city_id ? db.selectOne("cities", { columns: ["id", "name_ar"], filters: [eq("id", order.city_id)] }) : Promise.resolve(null),
  ]);
  let blocked: string | null = null;
  if (order.kind !== "part" || order.fulfillment !== "ship") blocked = "هذا الطلب ما هو توصيل";
  else if (existing) blocked = "للطلب شحنة من قبل: شحنة واحدة للعميل من مصدره الواحد";
  else if (order.stage !== "paid" && order.stage !== "prep") blocked = "الشحنة تُنشأ بعد الدفع ومطابقة القطع، والطلب الآن في مرحلة أخرى";
  const partKeys = new Map<string, string | null>();
  const refs = items.map((i) => i.item_ref).filter((v): v is string => !!v);
  if (refs.length) {
    const types = await db.select("part_types", { columns: ["key"], filters: [inList("key", refs)] });
    for (const t of types) partKeys.set(t.key, t.key);
  }
  return {
    order: { id: order.id, code: order.code, stage: order.stage, customer_name: order.customer_name, city_name: city?.name_ar ?? null, origin_id: order.origin_id, fulfillment: order.fulfillment },
    items: items.map((i) => ({ id: i.id, label: i.label, quantity: i.quantity, part_key: i.item_ref ? (partKeys.get(i.item_ref) ?? i.item_ref) : null })),
    carriers: carriers
      .filter((c) => c.active || carriers.length === 1)
      .map((c) => {
        const card = readCard(c.card);
        return { id: c.id, name: c.name, kind: c.kind, liability_limit: card.liability_limit, max_weight_kg: card.max_weight_kg, max_side_cm: card.max_side_cm, divisor: c.volumetric_divisor };
      }),
    origins,
    existing_shipment_id: existing?.id ?? null,
    blocked,
  };
}

/* ───────────── تحتاج تدخل، والإرجاع ───────────── */

export interface AttentionRow {
  order_id: string;
  order_code: string;
  customer_name: string;
  reason: string;
  stage: RequestsRow["stage"];
  shipment_id: string | null;
  updated_at: string;
  /** آخر «وصلت سليمة؟» */
  received: number | null;
  expected: number | null;
}

/** الطلبات التي فتحتها الشحنة: تعذّر أو رجعت أو ضاعت، أو ناقص أو تالف عند الوصول */
export async function loadAttention(db: Executor): Promise<AttentionRow[]> {
  const rows = await db.select("requests", {
    columns: ["id", "code", "customer_name", "needs_attention", "stage", "updated_at", "kind"],
    filters: [{ column: "needs_attention", op: "like", value: "shipment_%" }],
    order: [{ column: "updated_at", ascending: false }],
    limit: 200,
  });
  const arrivalRows = await db.select("requests", {
    columns: ["id", "code", "customer_name", "needs_attention", "stage", "updated_at", "kind"],
    filters: [{ column: "needs_attention", op: "like", value: "arrival_%" }],
    order: [{ column: "updated_at", ascending: false }],
    limit: 200,
  });
  const all = [...rows, ...arrivalRows];
  if (!all.length) return [];
  const ids = all.map((r) => r.id);
  const [ships, checks] = await Promise.all([
    db.select("shipments", { columns: ["id", "request_id", "created_at"], filters: [inList("request_id", ids)], order: [{ column: "created_at", ascending: false }] }),
    db.select("arrival_checks", { filters: [inList("request_id", ids)], order: [{ column: "at", ascending: false }] }),
  ]);
  return all.map((r) => {
    const check = checks.find((c) => c.request_id === r.id) ?? null;
    return {
      order_id: r.id,
      order_code: r.code,
      customer_name: r.customer_name,
      reason: r.needs_attention ?? "",
      stage: r.stage,
      shipment_id: ships.find((s) => s.request_id === r.id)?.id ?? null,
      updated_at: r.updated_at,
      received: check?.cartons_received ?? null,
      expected: check?.cartons_expected ?? null,
    };
  });
}

export interface ReturnRowView extends ReturnsRow {
  order_code: string;
  customer_name: string;
  claim: CarrierClaimsRow | null;
  /** شحنة الطلب الأصلية (لفتح المطالبة) */
  shipment_id: string | null;
}

export async function loadReturns(db: Executor): Promise<ReturnRowView[]> {
  const rows = await db.select("returns", { order: [{ column: "created_at", ascending: false }], limit: 200 });
  if (!rows.length) return [];
  const requestIds = [...new Set(rows.map((r) => r.request_id))];
  const [requests, claims, ships] = await Promise.all([
    db.select("requests", { columns: ["id", "code", "customer_name"], filters: [inList("id", requestIds)] }),
    db.select("carrier_claims", { filters: [inList("return_id", rows.map((r) => r.id))] }),
    db.select("shipments", { columns: ["id", "request_id", "kind"], filters: [inList("request_id", requestIds), eq("kind", "customer")] }),
  ]);
  return rows.map((r) => {
    const req = requests.find((x) => x.id === r.request_id);
    return {
      ...r,
      order_code: req?.code ?? "",
      customer_name: req?.customer_name ?? "",
      claim: claims.find((c) => c.return_id === r.id) ?? null,
      shipment_id: ships.find((s) => s.request_id === r.request_id)?.id ?? null,
    };
  });
}

/* ───────────── المخزون ───────────── */

export interface InventoryView extends InventoryRow {
  /** المتاح = الكمية - المحجوز */
  available_qty: number;
  /** تكلفة الصنف: للقائد وحده، وغيره null */
  cost: number | null;
  part_name: string | null;
  grade_name: string | null;
  supplier_name: string | null;
}

export interface InventoryMoveView {
  id: string;
  inventory_id: string;
  sku: string;
  name: string;
  qty: number;
  reason: string;
  at: string;
  actor_name: string | null;
}

export async function loadInventory(db: Executor): Promise<{
  items: InventoryView[];
  moves: InventoryMoveView[];
  restock_shipments: { id: string; label: string }[];
  parts: { key: string; name: string }[];
  grades: { key: string; name: string }[];
  suppliers: SuppliersRow[];
}> {
  const [items, costs, moves, parts, grades, suppliers, restock] = await Promise.all([
    db.select("inventory", { order: [{ column: "name" }] }),
    db.select("inventory_costs"),
    db.select("inventory_moves", { order: [{ column: "at", ascending: false }], limit: 100 }),
    db.select("part_types", { columns: ["key", "name"], order: [{ column: "name" }] }),
    db.select("grades", { columns: ["key", "name"], order: [{ column: "sort" }] }),
    db.select("suppliers", { order: [{ column: "name" }] }),
    db.select("shipments", { columns: ["id", "tracking_number", "carrier_name", "created_at", "status"], filters: [eq("kind", "restock")], order: [{ column: "created_at", ascending: false }], limit: 20 }),
  ]);
  const costById = new Map(costs.map((c) => [c.inventory_id, c.cost]));
  const partName = new Map(parts.map((p) => [p.key, p.name]));
  const gradeName = new Map(grades.map((g) => [g.key, g.name]));
  const supplierName = new Map(suppliers.map((s) => [s.code, s.name]));
  const itemById = new Map(items.map((i) => [i.id, i]));
  const staffIds = [...new Set(moves.map((m) => m.actor).filter((v): v is string => !!v))];
  const staff = staffIds.length ? await db.select("staff", { columns: ["id", "display_name"], filters: [inList("id", staffIds)] }) : [];
  const staffName = new Map(staff.map((s) => [s.id, s.display_name]));
  return {
    items: items.map((i) => ({
      ...i,
      available_qty: Math.max(0, i.qty_hail - i.qty_reserved),
      cost: costById.get(i.id) ?? null,
      part_name: i.part_key ? (partName.get(i.part_key) ?? null) : null,
      grade_name: i.grade ? (gradeName.get(i.grade) ?? null) : null,
      supplier_name: i.supplier_code ? (supplierName.get(i.supplier_code) ?? null) : null,
    })),
    moves: moves.map((m) => ({
      id: m.id,
      inventory_id: m.inventory_id,
      sku: itemById.get(m.inventory_id)?.sku ?? "",
      name: itemById.get(m.inventory_id)?.name ?? "",
      qty: m.qty,
      reason: m.reason,
      at: m.at,
      actor_name: m.actor ? (staffName.get(m.actor) ?? null) : null,
    })),
    restock_shipments: restock.map((s) => ({ id: s.id, label: `${s.carrier_name ?? "شحنة"}${s.tracking_number ? ` · ${s.tracking_number}` : ""}` })),
    parts: parts.map((p) => ({ key: p.key, name: p.name })),
    grades: grades.map((g) => ({ key: g.key, name: g.name })),
    suppliers,
  };
}

/* ───────────── المدن والناقلون ───────────── */

export interface CityView extends CitiesRow {
  lanes: CityLanesRow[];
  /** سبب أن المدينة غير جاهزة للتفعيل، أو null */
  missing: string[];
}

export interface CitiesPageData {
  cities: CityView[];
  carriers: CarriersRow[];
  pickups: { carrier_id: string; origin_id: string; pickup_time: string; handover: "pickup" | "dropoff" }[];
  origins: OriginsRow[];
  suppliers: SuppliersRow[];
  zones: { id: string; name: string }[];
}

export async function loadCitiesPage(db: Executor): Promise<CitiesPageData> {
  const [cities, lanes, carriers, pickups, origins, suppliers, zones] = await Promise.all([
    db.select("cities", { order: [{ column: "sort" }, { column: "name_ar" }] }),
    db.select("city_lanes"),
    db.select("carriers", { order: [{ column: "name" }] }),
    db.select("carrier_pickups"),
    db.select("origins", { order: [{ column: "sort" }] }),
    db.select("suppliers", { order: [{ column: "name" }] }),
    db.select("fee_zones", { order: [{ column: "sort" }] }),
  ]);
  const pickupCarriers = new Set(pickups.map((p) => p.carrier_id));
  return {
    cities: cities.map((c) => {
      const missing: string[] = [];
      if (!c.fee_zone_id) missing.push("منطقة الرسوم");
      const codes = Object.entries(c.carrier_codes ?? {}).filter(([, code]) => code.trim().length > 0);
      if (!codes.length) missing.push("رمز الناقل");
      else if (!codes.some(([carrier]) => pickupCarriers.has(carrier))) missing.push("موعد استلام الناقل");
      return { ...c, lanes: lanes.filter((l) => l.city_id === c.id), missing };
    }),
    carriers,
    pickups,
    origins,
    suppliers,
    zones: zones.map((z) => ({ id: z.id, name: z.name })),
  };
}

/* ───────────── عدّادات القسم ───────────── */

/** عدد الطلبات التي تحتاج تدخلاً بسبب الشحن، لشارة تبويب «تحتاج تدخل» */
export async function countAttention(db: Executor): Promise<number> {
  const [a, b] = await Promise.all([
    db.count("requests", [{ column: "needs_attention", op: "like", value: "shipment_%" }]),
    db.count("requests", [{ column: "needs_attention", op: "like", value: "arrival_%" }]),
  ]);
  return a + b;
}

