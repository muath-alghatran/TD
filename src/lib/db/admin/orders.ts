import "server-only";
/**
 * قراءات قسم الطلبات في لوحة التحكم (برومت v3.0 §5.3) بجلسة الموظف: قائمة الطلبات بكل الأنواع، وصفحة
 * الطلب بكل ما يلزم الإجراءات (البنود بمطابقتها، والدفعات، والخصومات، وطلبات التسعير، والرسائل، والسجل،
 * والمخزون والمصادر). القراءة عبر المنفّذ بلا تخزين (اللوحة ترى آخر قيمة)، والكتابة كلها بدوال القاعدة من
 * src/lib/actions/admin/orders.ts. لا تُرجع تكلفة ولا هامشاً: تنبيه الهامش علم واحد (order_margin_low).
 * الجوال يخرج مخفياً جزئياً لمن لا يملك view_full_phone. الأشكال كائنات بسيطة تعبر من الخادم للمتصفح.
 */
import {
  deadlineSettingsFrom,
  type DeadlineSettingsSource,
} from "@/components/requests/reply-promise";
import type { OrderClock, OrderListRow } from "@/lib/admin/orders/views";
import { maskPhone } from "@/lib/certificate-schema";
import {
  paymentClock,
  paymentStatusAt,
  replyClock,
  type DeadlineSettings,
} from "@/lib/domain/deadlines";
import { riyadhDate } from "@/lib/domain/working-hours";
import { eq, inList, isNull, type Executor } from "../exec/types";
import type {
  AddressesRow,
  DiscountRequestsRow,
  InvoicesRow,
  MaintenanceDocumentsRow,
  NotificationsRow,
  PaymentsRow,
  RequestEventsRow,
  RequestItemsRow,
  RequestNotesRow,
  RequestsRow,
  SettingValues,
  SuppliersRow,
} from "../types";

export type OrderSettings = Partial<SettingValues>;

/** كل الإعدادات خريطةً (الموظف يقرؤها كلها، والقيم كما خزّنها القائد) */
export async function loadOrderSettings(db: Executor): Promise<OrderSettings> {
  const rows = await db.select("settings", { columns: ["key", "value"] });
  return Object.fromEntries(rows.map((r) => [r.key, r.value])) as OrderSettings;
}

/** إعدادات المهل كما تحتاجها الدوال المشتركة */
export function deadlinesOf(settings: OrderSettings): DeadlineSettings {
  const source: DeadlineSettingsSource = {
    hours: settings.hours ?? { closed_weekdays: [5], periods: [] },
    holidays: settings.holidays ?? [],
    seasons: settings.seasons ?? [],
    reply_window_hours: settings.reply_window_hours ?? null,
    payment_window_hours: settings.payment_window_hours ?? null,
    outside_hours_offset_hours: settings.outside_hours_offset_hours ?? null,
  };
  return deadlineSettingsFrom(source);
}

/** الجوال للعرض: كاملاً بالصلاحية، وإلا «•••••••567» */
export function phoneForStaff(phone: string, canSeeFull: boolean): string {
  return canSeeFull ? phone : maskPhone(phone);
}

const REPLY_STAGES = ["requested", "awaiting_data"] as const;

/** العدّاد الظاهر في القائمة والصفحة: وعد الرد قبل الاعتماد، ومهلة رابط الدفع بعد «أرسلتها» */
export function clockOf(
  r: Pick<
    RequestsRow,
    | "stage"
    | "payment_status"
    | "submitted_at"
    | "paused_ms"
    | "awaiting_since"
    | "payment_link_sent_at"
  >,
  now: number,
  deadline: DeadlineSettings,
): OrderClock | null {
  if ((REPLY_STAGES as readonly string[]).includes(r.stage)) {
    const c = replyClock(
      {
        submitted_at: r.submitted_at,
        paused_ms: Number(r.paused_ms ?? 0),
        awaiting_since: r.awaiting_since,
      },
      now,
      deadline,
    );
    return {
      kind: "reply",
      due: c.due ? c.due.toISOString() : null,
      paused: c.paused,
      frozen_ms: c.paused ? c.remaining_ms : null,
    };
  }
  if (
    r.stage === "confirmed" &&
    r.payment_status === "unpaid" &&
    r.payment_link_sent_at
  ) {
    const c = paymentClock(r.payment_link_sent_at, now, deadline);
    if (c)
      return {
        kind: "payment",
        due: c.due ? c.due.toISOString() : null,
        paused: false,
        frozen_ms: null,
      };
  }
  return null;
}

/* ───────────── القائمة ───────────── */

const LIST_LIMIT = 600;

export async function loadOrderList(
  db: Executor,
  opts: { canSeeFullPhone: boolean; settings: OrderSettings; now?: number },
): Promise<OrderListRow[]> {
  const now = opts.now ?? Date.now();
  const deadline = deadlinesOf(opts.settings);
  const requests = await db.select("requests", {
    columns: [
      "id",
      "code",
      "kind",
      "stage",
      "payment_status",
      "payment_type",
      "customer_id",
      "customer_name",
      "customer_phone",
      "vehicle_label",
      "service_label",
      "fulfillment",
      "city_id",
      "total",
      "submitted_at",
      "slot_date",
      "slot_time",
      "approved_date",
      "approved_time",
      "needs_attention",
      "paused_ms",
      "awaiting_since",
      "payment_link_sent_at",
    ],
    order: [{ column: "submitted_at", ascending: false }],
    limit: LIST_LIMIT,
  });
  if (requests.length === 0) return [];

  const ids = requests.map((r) => r.id);
  const [unpricedItems, openPriceRequests, cities] = await Promise.all([
    db.select("request_items", {
      columns: ["request_id"],
      filters: [
        inList("request_id", ids),
        eq("status", "active"),
        isNull("unit_price"),
      ],
    }),
    db.select("price_requests", {
      columns: ["request_id"],
      filters: [eq("status", "open")],
    }),
    db.select("cities", { columns: ["id", "name_ar"] }),
  ]);
  const awaitingPricing = new Set<string>([
    ...unpricedItems.map((i) => i.request_id),
    ...openPriceRequests.map((p) => p.request_id),
  ]);
  const cityName = new Map(cities.map((c) => [c.id, c.name_ar]));
  const today = riyadhDate(now);

  return requests.map((r): OrderListRow => {
    const slotDate = r.approved_date ?? r.slot_date;
    const payment_status = paymentStatusAt(r, now, deadline);
    return {
      id: r.id,
      code: r.code,
      kind: r.kind,
      stage: r.stage,
      payment_status,
      payment_type: r.payment_type,
      customer_id: r.customer_id,
      customer_name: r.customer_name,
      customer_phone: phoneForStaff(r.customer_phone, opts.canSeeFullPhone),
      phone_search: opts.canSeeFullPhone
        ? r.customer_phone
        : r.customer_phone.slice(-3),
      vehicle_label: r.vehicle_label,
      service_label: r.service_label,
      fulfillment: r.fulfillment,
      city_name: r.city_id ? (cityName.get(r.city_id) ?? null) : null,
      total: r.total,
      submitted_at: r.submitted_at,
      submitted_today: riyadhDate(r.submitted_at) === today,
      slot_date: slotDate,
      slot_time: r.approved_time ?? r.slot_time,
      slot_today: slotDate === today,
      awaiting_pricing: awaitingPricing.has(r.id),
      needs_attention: r.needs_attention,
      clock: clockOf(r, now, deadline),
    };
  });
}

/** نسخة نصية للقائمة (للتحديث الحي): أحدث تعديل مع العدد */
export async function ordersVersionOf(db: Executor): Promise<string> {
  const [latest, count] = await Promise.all([
    db.selectOne("requests", {
      columns: ["updated_at"],
      order: [{ column: "updated_at", ascending: false }],
    }),
    db.count("requests"),
  ]);
  return `${latest?.updated_at ?? ""}|${count}`;
}

/* ───────────── صفحة الطلب ───────────── */

export interface DetailItem {
  id: string;
  item_type: RequestItemsRow["item_type"];
  item_ref: string | null;
  label: string;
  grade: string | null;
  grade_name: string | null;
  quantity: number;
  unit_price: number | null;
  warranty_months: number | null;
  price_locked: boolean;
  status: RequestItemsRow["status"];
  vehicle_label: string | null;
  part_number: string | null;
  brand: string | null;
  alternatives: string[];
  matched: boolean;
  /** هامش البند أقل من حد القائد (علم فقط) */
  margin_low: boolean;
  /** خيارات مخزون حائل لهذا البند: الكمية المتاحة */
  stock: { inventory_id: string; sku: string; available: number }[];
}

export interface DetailPriceRequest {
  id: string;
  item_id: string | null;
  item_type: string;
  label: string;
  grade_name: string | null;
  has_generation: boolean;
}

export interface DetailPayment {
  id: string;
  kind: PaymentsRow["kind"];
  method: PaymentsRow["method"];
  amount: number;
  reference: string | null;
  at: string;
  note: string | null;
}

export interface DetailNotification {
  id: string;
  template_key: string;
  opened_at: string | null;
  opened_by_name: string | null;
  sent_at: string | null;
}

export interface OrderDetail {
  id: string;
  code: string;
  kind: RequestsRow["kind"];
  stage: RequestsRow["stage"];
  payment_status: RequestsRow["payment_status"];
  payment_type: RequestsRow["payment_type"];
  payment_confirmation: RequestsRow["payment_confirmation"];
  fulfillment: RequestsRow["fulfillment"];
  service_key: string;
  service_label: string;
  problem_text: string | null;
  services: { service_slug: string | null; label: string; sort: number }[];
  vehicle_label: string;
  vehicle_slug: string | null;
  vehicle_generation_id: string | null;
  vin: string | null;
  has_istimara: boolean;
  /** شركة السيارة المختارة (للفحص عن تعارضها مع رقم الهيكل) */
  vehicle_make: string | null;
  customer: { id: string; name: string; phone: string; blocked: boolean };
  address: { recipient: string; city: string | null; line: string } | null;
  city_name: string | null;
  origin_id: string | null;
  slot_date: string | null;
  slot_time: string | null;
  approved_date: string | null;
  approved_time: string | null;
  amount: number | null;
  items_subtotal: number | null;
  shipping_fee: number | null;
  discount_amount: number | null;
  total: number | null;
  deposit_percent: number | null;
  needs_attention: string | null;
  awaiting_fields: string[];
  cancel_reason: string | null;
  submitted_at: string;
  approved_at: string | null;
  paid_at: string | null;
  delivered_at: string | null;
  payment_link_sent_at: string | null;
  promise: { days_min: number | null; days_max: number | null };
  clock: OrderClock | null;
  details: { label: string; value: string }[];
  notes_text: string;
  items: DetailItem[];
  removed_items: { id: string; label: string }[];
  price_requests: DetailPriceRequest[];
  discounts: (Pick<
    DiscountRequestsRow,
    "id" | "amount" | "percent" | "reason" | "status" | "decision_note" | "at"
  > & { requested_by_name: string | null })[];
  payments: DetailPayment[];
  paid_net: number;
  notifications: DetailNotification[];
  notes: { id: string; body: string; author: string | null; at: string }[];
  events: {
    id: string;
    type: RequestEventsRow["type"];
    from_stage: string | null;
    to_stage: string | null;
    data: unknown;
    actor_type: RequestEventsRow["actor_type"];
    actor_id: string | null;
    at: string;
    late: boolean;
  }[];
  staff_names: Record<string, string>;
  invoice: Pick<
    InvoicesRow,
    "id" | "number" | "token" | "kind" | "total"
  > | null;
  document: Pick<
    MaintenanceDocumentsRow,
    "id" | "number" | "token" | "issued_at"
  > | null;
  kashfiya: RequestsRow["kashfiya"];
  /** المصدر المعتمد وشحنة العميل */
  has_customer_shipment: boolean;
  /** تنبيه الهامش للمشرف: علم واحد بلا تكلفة */
  margin_low: boolean;
  origins: { id: string; name: string }[];
  suppliers: Pick<
    SuppliersRow,
    "code" | "name" | "return_terms" | "warranty_terms"
  >[];
  /** رقم الجوال الكامل غير موجود هنا: رابط wa.me يرجع من الإجراء عند الضغط */
  can_message: boolean;
}

function addressLine(
  a: Pick<
    AddressesRow,
    | "district"
    | "street"
    | "short_address"
    | "building_number"
    | "additional_number"
    | "postal_code"
  >,
): string {
  return [
    a.short_address,
    a.district,
    a.street,
    a.building_number ? `مبنى ${a.building_number}` : null,
    a.additional_number ? `إضافي ${a.additional_number}` : null,
    a.postal_code,
  ]
    .filter((p): p is string => !!p && p.trim() !== "")
    .join("، ");
}

export interface LoadDetailOptions {
  canSeeFullPhone: boolean;
  canMessage: boolean;
  settings: OrderSettings;
  now?: number;
}

export async function loadOrderDetail(
  db: Executor,
  code: string,
  opts: LoadDetailOptions,
): Promise<OrderDetail | null> {
  const now = opts.now ?? Date.now();
  const r = await db.selectOne("requests", { filters: [eq("code", code)] });
  if (!r) return null;
  const deadline = deadlinesOf(opts.settings);

  const [
    items,
    services,
    events,
    notes,
    notifications,
    payments,
    discounts,
    priceRequests,
    invoices,
    documents,
    origins,
    suppliers,
    grades,
    customer,
    address,
    city,
    staff,
    marginLow,
  ] = await Promise.all([
    db.select("request_items", {
      filters: [eq("request_id", r.id)],
      order: [{ column: "sort" }],
    }),
    db.select("request_services", {
      filters: [eq("request_id", r.id)],
      order: [{ column: "sort" }],
    }),
    db.select("request_events", {
      filters: [eq("request_id", r.id)],
      order: [{ column: "at", ascending: false }],
      limit: 200,
    }),
    db.select("request_notes", {
      filters: [eq("request_id", r.id)],
      order: [{ column: "created_at", ascending: false }],
    }),
    db.select("notifications", {
      filters: [eq("request_id", r.id)],
      order: [{ column: "created_at", ascending: false }],
    }),
    db.select("payments", {
      filters: [eq("request_id", r.id)],
      order: [{ column: "at" }],
    }),
    db.select("discount_requests", {
      filters: [eq("request_id", r.id)],
      order: [{ column: "at", ascending: false }],
    }),
    db.select("price_requests", {
      filters: [eq("request_id", r.id), eq("status", "open")],
      order: [{ column: "created_at" }],
    }),
    db.select("invoices", {
      filters: [eq("request_id", r.id)],
      order: [{ column: "issued_at", ascending: false }],
    }),
    db.select("maintenance_documents", {
      filters: [eq("request_id", r.id), eq("status", "valid")],
      limit: 1,
    }),
    db.select("origins", {
      columns: ["id", "name"],
      order: [{ column: "sort" }],
    }),
    db.select("suppliers", {
      columns: ["code", "name", "return_terms", "warranty_terms"],
    }),
    db.select("grades", { columns: ["key", "name"] }),
    db.selectOne("customers", {
      columns: ["id", "name", "phone", "blocked"],
      filters: [eq("id", r.customer_id)],
    }),
    r.address_id
      ? db.selectOne("addresses", { filters: [eq("id", r.address_id)] })
      : Promise.resolve(null),
    r.city_id
      ? db.selectOne("cities", {
          columns: ["id", "name_ar"],
          filters: [eq("id", r.city_id)],
        })
      : Promise.resolve(null),
    db.select("staff", { columns: ["id", "display_name"] }).catch(() => []),
    db.rpc("order_margin_low", { p_request: r.id }).catch(() => false),
  ]);

  const gradeName = new Map(grades.map((g) => [g.key, g.name]));
  const staffNames: Record<string, string> = Object.fromEntries(
    staff.map((s) => [s.id, s.display_name]),
  );

  // مخزون حائل للقطع النشطة (الاعتماد من حائل يحجز منه)
  const partItems = items.filter(
    (i) => i.status === "active" && i.item_type === "part" && i.item_ref,
  );
  const inventory =
    r.stage === "requested" && partItems.length > 0
      ? await db.select("inventory", {
          columns: [
            "id",
            "sku",
            "part_key",
            "grade",
            "qty_hail",
            "qty_reserved",
            "available",
          ],
          filters: [
            inList("part_key", [...new Set(partItems.map((i) => i.item_ref))]),
            eq("available", true),
          ],
        })
      : [];

  const itemVehicle = (i: RequestItemsRow) => i.vehicle?.label ?? null;
  const detailItems: DetailItem[] = items
    .filter((i) => i.status === "active")
    .map((i) => ({
      id: i.id,
      item_type: i.item_type,
      item_ref: i.item_ref,
      label: i.label,
      grade: i.grade,
      grade_name: i.grade ? (gradeName.get(i.grade) ?? i.grade) : null,
      quantity: i.quantity,
      unit_price: i.unit_price,
      warranty_months: i.warranty_months,
      price_locked: i.price_locked_at !== null,
      status: i.status,
      vehicle_label: itemVehicle(i),
      part_number: i.part_number,
      brand: i.brand,
      alternatives: i.alternatives ?? [],
      matched: i.matched_at !== null,
      margin_low: false,
      stock: inventory
        .filter(
          (v) =>
            v.part_key === i.item_ref &&
            (v.grade === null || v.grade === i.grade),
        )
        .map((v) => ({
          inventory_id: v.id,
          sku: v.sku,
          available: Math.max(0, v.qty_hail - v.qty_reserved),
        })),
    }));

  // علم الهامش على مستوى الطلب (بلا تكلفة)؛ البند الذي ينتظر تسعيراً لا يعرضه
  const paidNet = payments.reduce(
    (sum, p) => sum + (p.kind === "payment" ? p.amount : -p.amount),
    0,
  );
  const itemLabel = new Map(items.map((i) => [i.id, i]));

  const vehicleMake = r.vehicle_slug
    ? ((
        await db.selectOne("vehicles", {
          columns: ["slug", "brand_ar"],
          filters: [eq("slug", r.vehicle_slug)],
        })
      )?.brand_ar ?? null)
    : null;

  return {
    id: r.id,
    code: r.code,
    kind: r.kind,
    stage: r.stage,
    payment_status: paymentStatusAt(r, now, deadline),
    payment_type: r.payment_type,
    payment_confirmation: r.payment_confirmation,
    fulfillment: r.fulfillment,
    service_key: r.service_key,
    service_label: r.service_label,
    problem_text: r.problem_text,
    services: services.map((s) => ({
      service_slug: s.service_slug,
      label: s.label,
      sort: s.sort,
    })),
    vehicle_label: r.vehicle_label,
    vehicle_slug: r.vehicle_slug,
    vehicle_generation_id: r.vehicle_generation_id,
    vin: r.vin,
    has_istimara: r.istimara_media_id !== null,
    vehicle_make: vehicleMake,
    customer: {
      id: r.customer_id,
      name: customer?.name ?? r.customer_name,
      phone: phoneForStaff(
        customer?.phone ?? r.customer_phone,
        opts.canSeeFullPhone,
      ),
      blocked: customer?.blocked ?? false,
    },
    address: address
      ? {
          recipient: address.recipient_name,
          city: city?.name_ar ?? null,
          line: addressLine(address),
        }
      : null,
    city_name: city?.name_ar ?? null,
    origin_id: r.origin_id,
    slot_date: r.slot_date,
    slot_time: r.slot_time,
    approved_date: r.approved_date,
    approved_time: r.approved_time,
    amount: r.amount,
    items_subtotal: r.items_subtotal,
    shipping_fee: r.shipping_fee,
    discount_amount: r.discount_amount,
    total: r.total,
    deposit_percent: r.deposit_percent,
    needs_attention: r.needs_attention,
    awaiting_fields: r.awaiting_fields ?? [],
    cancel_reason: r.cancel_reason,
    submitted_at: r.submitted_at,
    approved_at: r.approved_at,
    paid_at: r.paid_at,
    delivered_at: r.delivered_at,
    payment_link_sent_at: r.payment_link_sent_at,
    promise: { days_min: r.promise_days_min, days_max: r.promise_days_max },
    clock: clockOf(r, now, deadline),
    details: r.details ?? [],
    notes_text: r.notes,
    items: detailItems,
    removed_items: items
      .filter((i) => i.status !== "active")
      .map((i) => ({ id: i.id, label: i.label })),
    price_requests: priceRequests.map((p) => ({
      id: p.id,
      item_id: p.request_item_id,
      item_type: p.item_type,
      label:
        p.item_type === "shipping"
          ? "رسوم الشحن"
          : ((p.request_item_id
              ? itemLabel.get(p.request_item_id)?.label
              : null) ??
            p.item_ref ??
            ""),
      grade_name: p.grade ? (gradeName.get(p.grade) ?? p.grade) : null,
      has_generation: p.generation_id !== null,
    })),
    discounts: discounts.map((d) => ({
      id: d.id,
      amount: d.amount,
      percent: d.percent,
      reason: d.reason,
      status: d.status,
      decision_note: d.decision_note,
      at: d.at,
      requested_by_name: d.requested_by
        ? (staffNames[d.requested_by] ?? null)
        : null,
    })),
    payments: payments.map((p) => ({
      id: p.id,
      kind: p.kind,
      method: p.method,
      amount: p.amount,
      reference: p.reference,
      at: p.at,
      note: p.note,
    })),
    paid_net: paidNet,
    notifications: notifications.map((n: NotificationsRow) => ({
      id: n.id,
      template_key: n.template_key,
      opened_at: n.opened_at,
      opened_by_name: n.opened_by ? (staffNames[n.opened_by] ?? null) : null,
      sent_at: n.sent_at,
    })),
    notes: notes.map((n: RequestNotesRow) => ({
      id: n.id,
      body: n.body,
      author: n.author ? (staffNames[n.author] ?? null) : null,
      at: n.created_at,
    })),
    events: events.map((e) => ({
      id: e.id,
      type: e.type,
      from_stage: e.from_stage,
      to_stage: e.to_stage,
      data: e.data,
      actor_type: e.actor_type,
      actor_id: e.actor_id,
      at: e.at,
      late: e.late,
    })),
    staff_names: staffNames,
    invoice: invoices[0]
      ? {
          id: invoices[0].id,
          number: invoices[0].number,
          token: invoices[0].token,
          kind: invoices[0].kind,
          total: invoices[0].total,
        }
      : null,
    document: documents[0]
      ? {
          id: documents[0].id,
          number: documents[0].number,
          token: documents[0].token,
          issued_at: documents[0].issued_at,
        }
      : null,
    kashfiya: r.kashfiya,
    has_customer_shipment:
      (await db
        .count("shipments", [eq("request_id", r.id), eq("kind", "customer")])
        .catch(() => 0)) > 0,
    margin_low: marginLow === true,
    origins,
    suppliers,
    can_message: opts.canMessage,
  };
}

/** رقم جوال العميل الكامل لرابط wa.me (يُقرأ عند الضغط فقط ولا يدخل الصفحة) */
export async function loadCustomerPhone(
  db: Executor,
  requestId: string,
): Promise<{
  phone: string;
  name: string;
  service_label: string;
  code: string;
} | null> {
  const r = await db.selectOne("requests", {
    columns: ["customer_phone", "customer_name", "service_label", "code"],
    filters: [eq("id", requestId)],
  });
  return r
    ? {
        phone: r.customer_phone,
        name: r.customer_name,
        service_label: r.service_label,
        code: r.code,
      }
    : null;
}
