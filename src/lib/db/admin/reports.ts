import "server-only";
/**
 * قراءات التقارير (برومت v3.0 §5.10، والملحق ب 2 و6.7) بجلسة الموظف عبر المنفّذ، بصلاحية reports: RLS
 * تفتح الطلبات والدفعات والشحنات والتقييمات والطلب المفقود لمن يحق له، وجدول تكلفة الشحنات (shipment_costs)
 * للقائد وحده فلا يصل لغيره حتى لو طُلب. الحسابات في src/components/admin/reports/model.ts. الصفوف تُقرأ
 * على صفحات (حد PostgREST 1000) إلى سقف صريح، فلا يُقطع تقرير بصمت (يُرجع `truncated`).
 */
import {
  commitmentSummary,
  funnel,
  groupDemand,
  ordersSummary,
  reviewsSummary,
  salesSummary,
  shippingSummary,
  unpricedParts,
  vatMeter,
  type CommitmentSummary,
  type DemandGroup,
  type FunnelStep,
  type OrdersSummary,
  type ReportPayment,
  type ReportRange,
  type ReportRequest,
  type ReviewsSummary,
  type SalesSummary,
  type ShippingSummary,
  type UnpricedGroup,
  type VatMeter,
} from "@/components/admin/reports/model";
import { normalizeArabic } from "@/lib/arabic-text";
import { STAFF_STAGE_LABELS } from "@/lib/domain/transitions";
import { riyadhDate } from "@/lib/domain/working-hours";
import { gte, inList, lt, neq, type Executor, type Filter } from "../exec/types";
import type { SettingValues, TableName, Tables } from "../types";
import { loadClockSettings, type AdminClockSettings } from "./today";

/** سقف الصفوف لكل قراءة */
export const REPORT_ROW_CAP = 20_000;
const PAGE = 1000;

function chunk<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

const REQUEST_COLUMNS = [
  "id",
  "code",
  "kind",
  "stage",
  "payment_status",
  "submitted_at",
  "approved_at",
  "paid_at",
  "delivered_at",
  "cancelled_at",
  "cancel_reason",
  "paused_ms",
  "awaiting_since",
  "total",
  "amount",
  "shipping_fee",
  "fulfillment",
  "city_id",
  "origin_id",
  "promise_days_max",
] as const satisfies readonly (keyof Tables["requests"])[];

const STAGE_ORDER = ["requested", "awaiting_data", "confirmed", "paid", "prep", "install", "ready", "shipped", "delivered", "cancelled"] as const;

async function readAll<N extends TableName>(
  db: Executor,
  table: N,
  columns: readonly (keyof Tables[N] & string)[],
  filters: readonly Filter[],
  order: keyof Tables[N] & string,
): Promise<{ rows: Tables[N][]; truncated: boolean }> {
  const rows: Tables[N][] = [];
  for (let offset = 0; offset < REPORT_ROW_CAP; offset += PAGE) {
    const page = await db.select(table, { columns, filters, order: [{ column: order, ascending: true }], limit: PAGE, offset });
    rows.push(...page);
    if (page.length < PAGE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

/* ───────────── الطلبات والمبيعات والتحويل والوعد ───────────── */

export interface OrdersReport {
  range: ReportRange;
  orders: OrdersSummary;
  sales: SalesSummary;
  funnel: FunnelStep[];
  commitment: CommitmentSummary;
  truncated: boolean;
  /** صفوف الطلبات لتصدير CSV */
  requests: ReportRequest[];
}

export async function loadRequestsInRange(db: Executor, range: Pick<ReportRange, "fromAt" | "toAt">): Promise<{ rows: ReportRequest[]; truncated: boolean }> {
  const { rows, truncated } = await readAll(db, "requests", REQUEST_COLUMNS, [gte("submitted_at", range.fromAt), lt("submitted_at", range.toAt)], "submitted_at");
  return { rows: rows as unknown as ReportRequest[], truncated };
}

export async function loadPaymentsInRange(db: Executor, fromAt: string, toAt: string): Promise<{ rows: ReportPayment[]; truncated: boolean }> {
  const { rows, truncated } = await readAll(db, "payments", ["request_id", "kind", "method", "amount", "at"], [gte("at", fromAt), lt("at", toAt)], "at");
  return { rows: rows as unknown as ReportPayment[], truncated };
}

/** نوع كل طلب دُفع له في الفترة (قد يكون الطلب أُرسل قبلها) */
async function kindsOf(db: Executor, requestIds: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const ids of chunk([...new Set(requestIds)], 200)) {
    const rows = await db.select("requests", { columns: ["id", "kind"], filters: [inList("id", ids)] });
    for (const r of rows) out.set(r.id, r.kind);
  }
  return out;
}

export async function loadOrdersReport(db: Executor, range: ReportRange, now: Date = new Date()): Promise<OrdersReport> {
  const [requests, payments, clock] = await Promise.all([loadRequestsInRange(db, range), loadPaymentsInRange(db, range.fromAt, range.toAt), loadClockSettings(db)]);
  const kinds = await kindsOf(db, payments.rows.map((p) => p.request_id));
  return {
    range,
    orders: ordersSummary(requests.rows, range, STAFF_STAGE_LABELS, STAGE_ORDER),
    sales: salesSummary(payments.rows, kinds, range),
    funnel: funnel(requests.rows),
    commitment: commitmentSummary(requests.rows, now, clock.deadline),
    truncated: requests.truncated || payments.truncated,
    requests: requests.rows,
  };
}

/* ───────────── القطع بلا سعر ───────────── */

export async function loadUnpriced(db: Executor): Promise<{ groups: UnpricedGroup[]; total: number }> {
  const [types, systems, grades, prices] = await Promise.all([
    db.select("part_types", { columns: ["key", "name", "system", "published", "sort"], order: [{ column: "sort" }, { column: "key" }] }),
    db.select("part_systems", { columns: ["key", "name", "sort"], order: [{ column: "sort" }] }),
    db.select("grades", { columns: ["key", "name", "sort"], order: [{ column: "sort" }] }),
    readAll(db, "prices", ["item_ref", "grade", "generation_id", "price", "id"], [{ column: "item_type", op: "eq", value: "part" }], "id"),
  ]);
  const groups = unpricedParts(types, systems, grades, prices.rows);
  return { groups, total: groups.reduce((a, g) => a + g.parts.length, 0) };
}

/* ───────────── الطلب المفقود ───────────── */

export async function loadDemandReport(db: Executor, range: ReportRange): Promise<{ groups: DemandGroup[]; total: number; truncated: boolean }> {
  const { rows, truncated } = await readAll(
    db,
    "demand_gap",
    ["id", "oem_number", "part_name", "make", "model", "city_name", "search_text", "reason", "created_at"],
    [gte("created_at", range.fromAt), lt("created_at", range.toAt)],
    "created_at",
  );
  return { groups: groupDemand(rows, normalizeArabic), total: rows.length, truncated };
}

/* ───────────── التقييمات والمطابقة ───────────── */

export interface UnmatchedItem {
  code: string;
  item: string;
  vehicle: string;
  comment: string | null;
  at: string;
}

export interface ReviewsReport {
  summary: ReviewsSummary;
  unmatched: UnmatchedItem[];
  recentComments: { code: string; rating: number | null; comment: string; at: string }[];
}

export async function loadReviewsReport(db: Executor, range: ReportRange): Promise<ReviewsReport> {
  const { rows } = await readAll(
    db,
    "reviews",
    ["id", "request_id", "used_at", "part_rating", "packing_rating", "delivery_rating", "matched", "comment"],
    [gte("used_at", range.fromAt), lt("used_at", range.toAt)],
    "used_at",
  );
  const summary = reviewsSummary(rows);
  const needed = rows.filter((r) => r.matched === false || (r.comment ?? "").trim() !== "");
  const requestIds = [...new Set(needed.map((r) => r.request_id))];
  const requests = new Map<string, { code: string; vehicle_label: string; service_label: string }>();
  for (const ids of chunk(requestIds, 200)) {
    for (const r of await db.select("requests", { columns: ["id", "code", "vehicle_label", "service_label"], filters: [inList("id", ids)] })) requests.set(r.id, r);
  }
  const unmatched: UnmatchedItem[] = rows
    .filter((r) => r.matched === false)
    .map((r) => {
      const req = requests.get(r.request_id);
      return { code: req?.code ?? "—", item: req?.service_label ?? "—", vehicle: req?.vehicle_label ?? "—", comment: r.comment, at: r.used_at ?? "" };
    })
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 50);
  const recentComments = rows
    .filter((r) => (r.comment ?? "").trim() !== "")
    .map((r) => ({ code: requests.get(r.request_id)?.code ?? "—", rating: r.part_rating, comment: (r.comment ?? "").trim(), at: r.used_at ?? "" }))
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 20);
  return { summary, unmatched, recentComments };
}

/* ───────────── الشحن (6.7) ───────────── */

export interface ShippingReport {
  range: ReportRange;
  summary: ShippingSummary;
  reviews: ReviewsSummary;
  /** التكلفة ظاهرة (للقائد وحده) */
  withCosts: boolean;
  truncated: boolean;
}

export async function loadShippingReport(db: Executor, range: ReportRange, opts: { leader: boolean }): Promise<ShippingReport> {
  const [requests, ships, cities, carriers, origins, clock, lateCredit, reviews] = await Promise.all([
    loadRequestsInRange(db, range),
    readAll(db, "shipments", ["id", "request_id", "kind", "origin_id", "carrier_id", "lane", "status", "created_at", "picked_up_at", "delivered_at"], [gte("created_at", range.fromAt), lt("created_at", range.toAt)], "created_at"),
    db.select("cities", { columns: ["id", "name_ar"] }),
    db.select("carriers", { columns: ["id", "name"] }),
    db.select("origins", { columns: ["id", "name"] }),
    loadClockSettings(db),
    db.selectOne("settings", { columns: ["key", "value"], filters: [{ column: "key", op: "eq", value: "late_credit" }] }),
    loadReviewsReport(db, range),
  ]);
  // طلبات الشحنات التي أُرسل طلبها قبل الفترة: نضمّها كي لا تفقد المدينة والرسوم
  const known = new Set(requests.rows.map((r) => r.id));
  const missing = [...new Set(ships.rows.map((s) => s.request_id).filter((id): id is string => id !== null && !known.has(id)))];
  const extra: ReportRequest[] = [];
  for (const ids of chunk(missing, 200)) {
    extra.push(...((await db.select("requests", { columns: REQUEST_COLUMNS, filters: [inList("id", ids)] })) as unknown as ReportRequest[]));
  }
  const allRequests = [...requests.rows, ...extra];

  const shipIds = ships.rows.map((s) => s.id);
  let costs: Map<string, number> | null = null;
  if (opts.leader) {
    costs = new Map();
    for (const ids of chunk(shipIds, 200)) for (const c of await db.select("shipment_costs", { columns: ["shipment_id", "cost"], filters: [inList("shipment_id", ids)] })) costs.set(c.shipment_id, c.cost);
  }
  const returns: { request_id: string; type: "withdrawal" | "our_error" | "transit_damage" | "warranty"; status: string }[] = [];
  for (const ids of chunk([...new Set(allRequests.map((r) => r.id))], 200)) {
    returns.push(...(await db.select("returns", { columns: ["request_id", "type", "status"], filters: [inList("request_id", ids), neq("status", "rejected")] })));
  }
  return {
    range,
    summary: shippingSummary({
      requests: allRequests,
      shipments: ships.rows as never,
      returns,
      costs,
      names: {
        cities: new Map(cities.map((c) => [c.id, c.name_ar])),
        carriers: new Map(carriers.map((c) => [c.id, c.name])),
        origins: new Map(origins.map((o) => [o.id, o.name])),
      },
      calendar: clock.deadline,
      lateCredit: (lateCredit?.value as SettingValues["late_credit"] | undefined) ?? null,
    }),
    reviews: reviews.summary,
    withCosts: opts.leader,
    truncated: requests.truncated || ships.truncated,
  };
}

/* ───────────── حد التسجيل في ضريبة القيمة المضافة ───────────── */

export async function loadVatMeter(db: Executor, now: Date = new Date()): Promise<{ meter: VatMeter; truncated: boolean }> {
  // أول الشهر قبل 11 شهراً بتوقيت الرياض
  const [y, m] = riyadhDate(now).split("-").map(Number);
  const idx = y * 12 + (m - 1) - 11;
  const since = `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}-01`;
  const { rows, truncated } = await loadPaymentsInRange(db, new Date(`${since}T00:00:00+03:00`).toISOString(), new Date(now.getTime() + 1000).toISOString());
  return { meter: vatMeter(rows, now), truncated };
}

export type { AdminClockSettings };
