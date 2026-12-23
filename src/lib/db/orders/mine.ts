import "server-only";
/**
 * «طلباتي» من القاعدة بجلسة العميل (برومت v3.0 §4.1): كود واحد فوق المنفّذ، وRLS تقصر كل قراءة على
 * طلباته وبنوده وشحناته وفواتيره وتقييمه ووثيقته. لا localStorage. تبني OrderSummary للقائمة وOrderView
 * للتفصيل (النوعان في src/components/orders/model)، وفيهما موعد الرد ومهلة الدفع محسوبان بالدوام
 * (src/lib/domain) فيتطابق الخادم والمتصفح.
 */
import {
  hasDocumentKind,
  type OrderAddressView,
  type OrderEventView,
  type OrderLineView,
  type OrderShipmentView,
  type OrderSummary,
  type OrderView,
} from "@/components/orders/model";
import { deadlineSettingsFrom, replyDueText } from "@/components/requests/reply-promise";
import { getPublicSettings, getShippingTables } from "@/lib/data";
import type { Executor } from "@/lib/db/exec/types";
import { eq, inList } from "@/lib/db/exec/types";
import type { MaintenanceDocumentsRow, RequestsRow } from "@/lib/db/types";
import { paymentClock, paymentStatusAt, type DeadlineSettings } from "@/lib/domain/deadlines";
import type { PaymentStatus } from "@/lib/domain/types";
import { formatRiyadhDayTime, riyadhDate } from "@/lib/domain/working-hours";
import type { MaintenanceDocumentRow } from "@/data/maintenance-documents";

const SUMMARY_COLUMNS = [
  "id",
  "code",
  "kind",
  "stage",
  "payment_status",
  "fulfillment",
  "service_label",
  "vehicle_label",
  "problem_text",
  "submitted_at",
  "paused_ms",
  "awaiting_since",
  "slot_date",
  "slot_time",
  "approved_date",
  "approved_time",
  "total",
  "amount",
  "cancel_reason",
  "delivered_at",
  "updated_at",
  "payment_link_sent_at",
] as const satisfies readonly (keyof RequestsRow)[];

type SummaryRow = Pick<RequestsRow, (typeof SUMMARY_COLUMNS)[number]>;

/** إعدادات المهل من الإعدادات العامة */
export async function loadDeadlineSettings(): Promise<{ deadlines: DeadlineSettings; return_days: number; damage_report_hours: number }> {
  const s = await getPublicSettings();
  return {
    deadlines: deadlineSettingsFrom(s),
    return_days: s.return_days,
    damage_report_hours: s.damage_report_hours,
  };
}

/** النص الظاهر لموعد الرد أو مهلة الدفع، وهل ينتظر العميل إجراءً */
export function deadlineLine(row: SummaryRow, deadlines: DeadlineSettings, now: Date): { text: string | null; needs_you: boolean; payment_status: PaymentStatus } {
  const payment_status = paymentStatusAt(row, now, deadlines);
  if (row.stage === "requested" || row.stage === "awaiting_data") {
    return { text: replyDueText({ submitted_at: row.submitted_at, paused_ms: row.paused_ms, awaiting_since: row.awaiting_since }, deadlines, now), needs_you: row.stage === "awaiting_data", payment_status };
  }
  if (row.stage === "confirmed" && row.payment_status === "unpaid") {
    if (payment_status === "expired") return { text: "انتهت مهلة الدفع، كلمنا نجدد لك الرابط", needs_you: true, payment_status };
    const clock = paymentClock(row.payment_link_sent_at, now, deadlines);
    if (clock?.due) return { text: `رابط الدفع ينتهي ${formatRiyadhDayTime(clock.due, now)}`, needs_you: true, payment_status };
    return { text: "رابط الدفع يوصلك على واتساب", needs_you: true, payment_status };
  }
  return { text: null, needs_you: false, payment_status };
}

async function servicesOf(db: Executor, ids: readonly string[]): Promise<Map<string, OrderSummary["services"]>> {
  const map = new Map<string, OrderSummary["services"]>();
  if (ids.length === 0) return map;
  const rows = await db.select("request_services", { columns: ["request_id", "service_slug", "label", "sort"], filters: [inList("request_id", ids)], order: [{ column: "sort" }] });
  for (const r of rows) {
    const list = map.get(r.request_id) ?? [];
    list.push({ service_slug: r.service_slug, label: r.label, sort: r.sort });
    map.set(r.request_id, list);
  }
  return map;
}

async function latestShipments(db: Executor, ids: readonly string[]): Promise<Map<string, OrderSummary["shipment_status"]>> {
  const map = new Map<string, OrderSummary["shipment_status"]>();
  if (ids.length === 0) return map;
  const rows = await db.select("shipments", {
    columns: ["request_id", "status", "kind", "created_at"],
    filters: [inList("request_id", ids), eq("kind", "customer")],
    order: [{ column: "created_at", ascending: false }],
  });
  for (const r of rows) if (r.request_id && !map.has(r.request_id)) map.set(r.request_id, r.status);
  return map;
}

function toSummary(row: SummaryRow, services: OrderSummary["services"], shipment: OrderSummary["shipment_status"], deadlines: DeadlineSettings, now: Date): OrderSummary {
  const line = deadlineLine(row, deadlines, now);
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    stage: row.stage,
    payment_status: line.payment_status,
    fulfillment: row.fulfillment,
    service_label: row.service_label,
    vehicle_label: row.vehicle_label,
    problem_text: row.problem_text,
    services,
    submitted_at: row.submitted_at,
    paused_ms: Number(row.paused_ms ?? 0),
    awaiting_since: row.awaiting_since,
    slot_date: row.slot_date,
    slot_time: row.slot_time,
    approved_date: row.approved_date,
    approved_time: row.approved_time,
    total: row.total,
    amount: row.amount,
    cancel_reason: row.cancel_reason,
    delivered_at: row.delivered_at,
    updated_at: row.updated_at,
    deadline_text: line.text,
    needs_you: line.needs_you,
    shipment_status: shipment,
  };
}

/** كل طلبات العميل الداخل، الأحدث أولاً (RLS: طلباته فقط) */
export async function listMyOrders(db: Executor, customerId: string, now: Date = new Date()): Promise<OrderSummary[]> {
  const [{ deadlines }, rows] = await Promise.all([
    loadDeadlineSettings(),
    db.select("requests", { columns: SUMMARY_COLUMNS, filters: [eq("customer_id", customerId)], order: [{ column: "submitted_at", ascending: false }], limit: 200 }),
  ]);
  const ids = rows.map((r) => r.id);
  const [services, shipments] = await Promise.all([servicesOf(db, ids), latestShipments(db, ids)]);
  return rows.map((r) => toSummary(r, services.get(r.id) ?? [], shipments.get(r.id) ?? null, deadlines, now));
}

/** نسخة نصية لتغيّر طلبات العميل (للتحديث الحي): أحدث تعديل مع العدد */
export async function ordersVersion(db: Executor, customerId: string): Promise<string> {
  const rows = await db.select("requests", { columns: ["id", "updated_at", "stage", "payment_status"], filters: [eq("customer_id", customerId)], order: [{ column: "updated_at", ascending: false }], limit: 200 });
  const shipments = rows.length > 0 ? await db.select("shipments", { columns: ["id", "status", "updated_at"], filters: [inList("request_id", rows.map((r) => r.id))] }) : [];
  return `${rows.length}|${rows.map((r) => `${r.id}:${r.stage}:${r.payment_status}:${r.updated_at}`).join(",")}|${shipments.map((s) => `${s.id}:${s.status}:${s.updated_at}`).join(",")}`;
}

function addressView(a: { id: string; city_id: string; recipient_name: string; district: string | null; short_address: string | null }): OrderAddressView {
  return { id: a.id, city_id: a.city_id, recipient_name: a.recipient_name, district: a.district, short_address: a.short_address };
}

/** طلب واحد بكل ما يحتاجه تتبعه، أو null إن لم يكن لهذا العميل */
export async function getMyOrder(db: Executor, customerId: string, id: string, now: Date = new Date()): Promise<OrderView | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const req = await db.selectOne("requests", { filters: [eq("id", id), eq("customer_id", customerId)] });
  if (!req) return null;
  const [{ deadlines, return_days, damage_report_hours }, items, services, events, shipments, arrivals, returns, invoice, review, docs, origin, city, address] = await Promise.all([
    loadDeadlineSettings(),
    db.select("request_items", { filters: [eq("request_id", id)], order: [{ column: "sort" }] }),
    servicesOf(db, [id]),
    db.select("request_events", { columns: ["type", "to_stage", "at"], filters: [eq("request_id", id)], order: [{ column: "at" }] }),
    db.select("shipments", { filters: [eq("request_id", id), eq("kind", "customer")], order: [{ column: "created_at", ascending: false }] }),
    db.select("arrival_checks", { filters: [eq("request_id", id)], order: [{ column: "at", ascending: false }], limit: 1 }),
    db.select("returns", { columns: ["id", "type", "status", "receipt_number", "created_at", "decision_note", "refund_amount"], filters: [eq("request_id", id)], order: [{ column: "created_at", ascending: false }] }),
    db.selectOne("invoices", { columns: ["token", "number", "is_trial", "type", "token_revoked_at"], filters: [eq("request_id", id), eq("kind", "invoice")], order: [{ column: "issued_at", ascending: false }] }),
    db.selectOne("reviews", { columns: ["token", "used_at"], filters: [eq("request_id", id)] }),
    db.select("maintenance_documents", { columns: ["token", "number", "status"], filters: [eq("request_id", id)], order: [{ column: "issued_at", ascending: false }], limit: 1 }),
    // اسم المصدر من قراءة الموقع العامة (أعمدته العامة فقط): جلسة العميل لا تقرأ جدول المصادر
    req.origin_id ? getShippingTables().then((t) => t.origins.find((o) => o.id === req.origin_id) ?? null) : Promise.resolve(null),
    req.city_id ? db.selectOne("cities", { columns: ["name_ar"], filters: [eq("id", req.city_id)] }) : Promise.resolve(null),
    req.address_id ? db.selectOne("addresses", { filters: [eq("id", req.address_id)] }) : Promise.resolve(null),
  ]);

  const packages = shipments.length > 0 ? await db.select("shipment_packages", { columns: ["shipment_id"], filters: [inList("shipment_id", shipments.map((s) => s.id))] }) : [];
  const cartons = new Map<string, number>();
  for (const p of packages) cartons.set(p.shipment_id, (cartons.get(p.shipment_id) ?? 0) + 1);

  const grades = await gradeNames(db, items.map((i) => i.grade));
  const lines: OrderLineView[] = items
    .filter((i) => i.status !== "removed")
    .map((i) => ({
      id: i.id,
      label: i.label,
      item_type: i.item_type,
      grade_name: i.grade ? (grades.get(i.grade) ?? null) : null,
      quantity: i.quantity,
      unit_price: i.unit_price,
      warranty_months: i.warranty_months,
      status: i.status,
    }));

  const shipmentViews: OrderShipmentView[] = shipments.map((s) => ({
    id: s.id,
    status: s.status,
    carrier_name: s.carrier_name,
    tracking_number: s.tracking_number,
    tracking_url: s.tracking_url,
    expected_at: s.expected_at,
    delivered_at: s.delivered_at,
    cartons: cartons.get(s.id) ?? 0,
  }));

  const eventViews: OrderEventView[] = events.filter((e) => e.type === "stage" || e.type === "shipment").map((e) => ({ type: e.type, to_stage: e.to_stage, at: e.at }));

  const addresses = req.city_id
    ? (await db.select("addresses", { filters: [eq("customer_id", customerId), eq("city_id", req.city_id)], order: [{ column: "created_at", ascending: false }] })).map(addressView)
    : [];

  const summaryRow = pickSummary(req);
  const base = toSummary(summaryRow, services.get(id) ?? [], shipmentViews[0]?.status ?? null, deadlines, now);
  const arrival = arrivals[0];
  const doc = docs[0];
  const showDocument = !!doc && doc.status === "valid" && hasDocumentKind(base);

  return {
    ...base,
    details: (req.details ?? []).map((d) => ({ label: d.label, value: d.value })),
    notes: req.notes,
    city_name: city?.name_ar ?? null,
    city_id: req.city_id,
    address: address ? addressView(address) : null,
    origin_name: origin?.name ?? null,
    items_subtotal: req.items_subtotal,
    shipping_fee: req.shipping_fee,
    discount_amount: req.discount_amount,
    payment_type: req.payment_type,
    payment_confirmation: req.payment_confirmation,
    payment_link_sent_at: req.payment_link_sent_at,
    paid_at: req.paid_at,
    cancelled_at: req.cancelled_at,
    awaiting_fields: req.awaiting_fields,
    has_vin: !!req.vin || !!req.istimara_media_id,
    needs_attention: req.needs_attention,
    promise_days_min: req.promise_days_min,
    promise_days_max: req.promise_days_max,
    lines,
    shipments: shipmentViews,
    events: eventViews,
    arrival: arrival ? { cartons_expected: arrival.cartons_expected, cartons_received: arrival.cartons_received, ok: arrival.ok, at: arrival.at } : null,
    returns: returns.map((r) => ({
      id: r.id,
      type: r.type,
      status: r.status,
      receipt_number: r.receipt_number,
      created_at: r.created_at,
      decision_note: r.decision_note,
      refund_amount: r.status === "refunded" ? r.refund_amount : null,
    })),
    invoice: invoice && !invoice.token_revoked_at ? { token: invoice.token, number: invoice.number, is_trial: invoice.is_trial, type: invoice.type } : null,
    review: review ? { token: review.token, used: review.used_at !== null } : null,
    document: showDocument ? { token: doc.token, number: doc.number } : null,
    addresses,
    return_days,
    damage_report_hours,
    now: now.toISOString(),
  };
}

function pickSummary(req: RequestsRow): SummaryRow {
  const out: Record<string, unknown> = {};
  for (const key of SUMMARY_COLUMNS) out[key] = req[key];
  return out as unknown as SummaryRow;
}

async function gradeNames(db: Executor, keys: readonly (string | null)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(keys.filter((k): k is string => !!k))];
  if (wanted.length === 0) return new Map();
  const rows = await db.select("grades", { columns: ["key", "name"], filters: [inList("key", wanted)] });
  return new Map(rows.map((r) => [r.key, r.name]));
}

/** وثيقة الصيانة لطلب العميل (RLS: owns_request) مع ما يلزم لتقرير أهليتها، أو null إن لم يكن الطلب له */
export async function getMyDocumentRow(
  db: Executor,
  customerId: string,
  requestId: string,
): Promise<{ row: MaintenanceDocumentsRow | null; kind: RequestsRow["kind"]; fulfillment: RequestsRow["fulfillment"]; stage: RequestsRow["stage"]; code: string } | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) return null;
  const req = await db.selectOne("requests", { columns: ["id", "kind", "fulfillment", "stage", "code"], filters: [eq("id", requestId), eq("customer_id", customerId)] });
  if (!req) return null;
  const row = await db.selectOne("maintenance_documents", { filters: [eq("request_id", requestId)], order: [{ column: "issued_at", ascending: false }] });
  return { row, kind: req.kind, fulfillment: req.fulfillment, stage: req.stage, code: req.code };
}

/** صف وثيقة الجدول بشكل صف المحتوى الذي يقرؤه قالب الوثيقة (التاريخ بتوقيت الرياض) */
export function documentRowOf(row: MaintenanceDocumentsRow, trial = false): MaintenanceDocumentRow {
  return {
    id: row.id,
    token: row.token,
    number: row.number,
    request_id: row.request_id,
    issued_at: riyadhDate(row.issued_at),
    // في بيئة التجربة تُختم الوثيقة «نموذج»: ما صدر فيها ليس وثيقة حقيقية
    sample: row.sample || trial,
    status: row.status,
    customer_phone: row.customer_phone,
    vehicle: row.vehicle as unknown as MaintenanceDocumentRow["vehicle"],
    services: row.services,
    parts: row.parts as unknown as MaintenanceDocumentRow["parts"],
    electrical_readings: row.electrical_readings as unknown as MaintenanceDocumentRow["electrical_readings"],
    alignment_readings: row.alignment_readings as unknown as MaintenanceDocumentRow["alignment_readings"],
    photos: row.photos as unknown as MaintenanceDocumentRow["photos"],
    warranty_items: row.warranty_items as unknown as MaintenanceDocumentRow["warranty_items"],
  };
}
