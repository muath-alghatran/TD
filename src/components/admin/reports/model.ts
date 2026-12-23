/**
 * حسابات التقارير (برومت v3.0 §5.10 والملحق ب 2 و6.7): دوال صافية على صفوف بسيطة تقرؤها
 * src/lib/db/admin/reports.ts، فتُختبر بلا قاعدة. المبالغ بالهللة أعداداً صحيحة، والأيام بتوقيت الرياض.
 * بلا server-only: آمنة للمتصفح (الجداول والرسوم تستعمل أشكالها).
 */
import { guardCsvFormula } from "@/lib/csv";
import { replyDueAt, type DeadlineSettings } from "@/lib/domain/deadlines";
import type { Instant } from "@/lib/domain/types";
import { addCalendarDays, countWorkingDays, DAY_MS, HOUR_MS, riyadhDate, toMs, weekdayOf, type WorkingCalendar } from "@/lib/domain/working-hours";

/* ───────────── الفترة ───────────── */

export const RANGE_PRESETS = [
  { key: "today", label: "اليوم" },
  { key: "7d", label: "آخر 7 أيام" },
  { key: "30d", label: "آخر 30 يوماً" },
  { key: "month", label: "هذا الشهر" },
  { key: "90d", label: "آخر 90 يوماً" },
] as const;

export type RangePresetKey = (typeof RANGE_PRESETS)[number]["key"];

export interface ReportRange {
  /** مفتاح الاختيار: preset أو custom */
  key: RangePresetKey | "custom";
  /** أول يوم وآخر يوم شاملين (YYYY-MM-DD بتوقيت الرياض) */
  from: string;
  to: string;
  /** حدّا الاستعلام: [fromAt, toAt) باللحظة */
  fromAt: string;
  toAt: string;
  label: string;
  days: number;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_RANGE_DAYS = 400;

function isRealDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function dayStartIso(date: string): string {
  return new Date(`${date}T00:00:00+03:00`).toISOString();
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
}

/** الفترة من معاملات الرابط (range أو from وto)، والافتراضي آخر 30 يوماً */
export function resolveRange(params: { range?: string | null; from?: string | null; to?: string | null }, now: Instant): ReportRange {
  const today = riyadhDate(now);
  const build = (key: ReportRange["key"], from: string, to: string, label: string): ReportRange => ({
    key,
    from,
    to,
    fromAt: dayStartIso(from),
    toAt: dayStartIso(addCalendarDays(to, 1)),
    label,
    days: daysBetween(from, to),
  });
  if (params.from && params.to && isRealDate(params.from) && isRealDate(params.to) && params.from <= params.to) {
    const days = daysBetween(params.from, params.to);
    const to = days > MAX_RANGE_DAYS ? addCalendarDays(params.from, MAX_RANGE_DAYS - 1) : params.to;
    return build("custom", params.from, to, `${params.from} إلى ${to}`);
  }
  switch (params.range) {
    case "today":
      return build("today", today, today, "اليوم");
    case "7d":
      return build("7d", addCalendarDays(today, -6), today, "آخر 7 أيام");
    case "month":
      return build("month", `${today.slice(0, 8)}01`, today, "هذا الشهر");
    case "90d":
      return build("90d", addCalendarDays(today, -89), today, "آخر 90 يوماً");
    default:
      return build("30d", addCalendarDays(today, -29), today, "آخر 30 يوماً");
  }
}

/** كل أيام الفترة بالترتيب */
export function daysOf(range: Pick<ReportRange, "from" | "to">): string[] {
  const out: string[] = [];
  for (let d = range.from; d <= range.to && out.length <= MAX_RANGE_DAYS; d = addCalendarDays(d, 1)) out.push(d);
  return out;
}

/* ───────────── أشكال الإدخال ───────────── */

export interface ReportRequest {
  id: string;
  code: string;
  kind: "booking" | "keys" | "part" | "tasfiya" | "tow";
  stage: string;
  payment_status: string;
  submitted_at: string;
  approved_at: string | null;
  paid_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  paused_ms: number;
  awaiting_since: string | null;
  total: number | null;
  amount: number | null;
  shipping_fee: number | null;
  fulfillment: "fit" | "pickup" | "ship" | "local" | null;
  city_id: string | null;
  origin_id: string | null;
  promise_days_max: number | null;
}

export interface ReportPayment {
  request_id: string;
  kind: "payment" | "refund";
  method: "cash" | "manual_link" | "moyasar";
  amount: number;
  at: string;
}

export interface Bucket {
  key: string;
  label: string;
  count: number;
}

export interface DayPoint {
  date: string;
  value: number;
}

export const KIND_ORDER = ["booking", "part", "keys", "tasfiya", "tow"] as const;
export const KIND_NAMES: Readonly<Record<string, string>> = { booking: "حجز", part: "قطع", keys: "مفاتيح", tasfiya: "تصفية", tow: "سطحة" };
export const METHOD_NAMES: Readonly<Record<string, string>> = { cash: "كاش في المركز", manual_link: "رابط دفع", moyasar: "ميسّر" };

/** الطلب مدفوع فعلاً (دخل المبيعات): دفع أُكِّد ولو استُرد بعضه */
export function isPaidRequest(r: Pick<ReportRequest, "paid_at">): boolean {
  return r.paid_at !== null;
}

/* ───────────── الطلبات ───────────── */

export interface OrdersSummary {
  total: number;
  byKind: Bucket[];
  byStage: Bucket[];
  perDay: DayPoint[];
  cancelled: number;
}

export function ordersSummary(requests: readonly ReportRequest[], range: Pick<ReportRange, "from" | "to">, stageLabels: Readonly<Record<string, string>>, stageOrder: readonly string[]): OrdersSummary {
  const kinds = new Map<string, number>();
  const stages = new Map<string, number>();
  const days = new Map<string, number>(daysOf(range).map((d) => [d, 0]));
  let cancelled = 0;
  for (const r of requests) {
    kinds.set(r.kind, (kinds.get(r.kind) ?? 0) + 1);
    stages.set(r.stage, (stages.get(r.stage) ?? 0) + 1);
    const day = riyadhDate(r.submitted_at);
    if (days.has(day)) days.set(day, (days.get(day) ?? 0) + 1);
    if (r.stage === "cancelled") cancelled += 1;
  }
  return {
    total: requests.length,
    byKind: KIND_ORDER.map((k) => ({ key: k, label: KIND_NAMES[k] ?? k, count: kinds.get(k) ?? 0 })),
    byStage: stageOrder.map((s) => ({ key: s, label: stageLabels[s] ?? s, count: stages.get(s) ?? 0 })),
    perDay: [...days].map(([date, value]) => ({ date, value })),
    cancelled,
  };
}

/* ───────────── المبيعات المدفوعة ───────────── */

export interface SalesSummary {
  gross: number;
  refunds: number;
  net: number;
  payments: number;
  byMethod: { key: string; label: string; net: number }[];
  byKind: { key: string; label: string; net: number }[];
  perDay: DayPoint[];
}

/** المبيعات المدفوعة: الدفعات ناقص المستردات داخل الفترة، موزعة على طريقة الدفع ونوع الطلب واليوم */
export function salesSummary(payments: readonly ReportPayment[], kindByRequest: ReadonlyMap<string, string>, range: Pick<ReportRange, "from" | "to">): SalesSummary {
  const methods = new Map<string, number>();
  const kinds = new Map<string, number>();
  const days = new Map<string, number>(daysOf(range).map((d) => [d, 0]));
  let gross = 0;
  let refunds = 0;
  let count = 0;
  for (const p of payments) {
    const signed = p.kind === "refund" ? -p.amount : p.amount;
    if (p.kind === "refund") refunds += p.amount;
    else {
      gross += p.amount;
      count += 1;
    }
    methods.set(p.method, (methods.get(p.method) ?? 0) + signed);
    const kind = kindByRequest.get(p.request_id) ?? "other";
    kinds.set(kind, (kinds.get(kind) ?? 0) + signed);
    const day = riyadhDate(p.at);
    if (days.has(day)) days.set(day, (days.get(day) ?? 0) + signed);
  }
  return {
    gross,
    refunds,
    net: gross - refunds,
    payments: count,
    byMethod: Object.keys(METHOD_NAMES).map((k) => ({ key: k, label: METHOD_NAMES[k], net: methods.get(k) ?? 0 })),
    byKind: [...KIND_ORDER, "other" as const].map((k) => ({ key: k, label: KIND_NAMES[k] ?? "غير محدد", net: kinds.get(k) ?? 0 })).filter((b) => b.key !== "other" || b.net !== 0),
    perDay: [...days].map(([date, value]) => ({ date, value })),
  };
}

/* ───────────── التحويل ───────────── */

export interface FunnelStep {
  key: "submitted" | "approved" | "paid";
  label: string;
  count: number;
  /** من الخطوة السابقة، أو null للأولى أو عند الصفر */
  fromPrevious: number | null;
  /** من المُرسَل */
  fromSubmitted: number | null;
}

export function ratio(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

/** أُرسل ثم اعتُمد ثم دُفع: كل طلب يُعد في الخطوة إن بلغها ولو ألغي بعدها */
export function funnel(requests: readonly ReportRequest[]): FunnelStep[] {
  const submitted = requests.length;
  const approved = requests.filter((r) => r.approved_at !== null).length;
  const paid = requests.filter(isPaidRequest).length;
  return [
    { key: "submitted", label: "أُرسل", count: submitted, fromPrevious: null, fromSubmitted: ratio(submitted, submitted) },
    { key: "approved", label: "اعتُمد", count: approved, fromPrevious: ratio(approved, submitted), fromSubmitted: ratio(approved, submitted) },
    { key: "paid", label: "دُفع", count: paid, fromPrevious: ratio(paid, approved), fromSubmitted: ratio(paid, submitted) },
  ];
}

/* ───────────── الالتزام بوعد 12 ساعة ───────────── */

export type CommitmentState = "met" | "late" | "open_overdue" | "open";

export interface CommitmentSummary {
  met: number;
  late: number;
  openOverdue: number;
  open: number;
  /** من حُسم أمره (met + late + open_overdue)، أو null */
  rate: number | null;
  /** أبطأ الطلبات تأخراً بالساعات، مرتبة تنازلياً (حتى 10) */
  worst: { code: string; hours: number; open: boolean }[];
}

/** الرد = الاعتماد أو الإلغاء (أول ما يحدث). الموعد من replyDueAt (الدوام والمهل خارج الدوام ومدد الانتظار) */
export function commitmentState(r: ReportRequest, now: Instant, settings: DeadlineSettings): { state: CommitmentState; lateMs: number } {
  const due = replyDueAt({ submitted_at: r.submitted_at, paused_ms: r.paused_ms, awaiting_since: r.awaiting_since }, settings).getTime();
  const repliedAt = [r.approved_at, r.cancelled_at].filter((x): x is string => x !== null).map(toMs).sort((a, b) => a - b)[0] ?? null;
  if (repliedAt !== null) return repliedAt <= due ? { state: "met", lateMs: 0 } : { state: "late", lateMs: repliedAt - due };
  const nowMs = toMs(now);
  if (r.awaiting_since !== null) return { state: "open", lateMs: 0 };
  return nowMs > due ? { state: "open_overdue", lateMs: nowMs - due } : { state: "open", lateMs: 0 };
}

export function commitmentSummary(requests: readonly ReportRequest[], now: Instant, settings: DeadlineSettings): CommitmentSummary {
  let met = 0;
  let late = 0;
  let openOverdue = 0;
  let open = 0;
  const worst: CommitmentSummary["worst"] = [];
  for (const r of requests) {
    const { state, lateMs } = commitmentState(r, now, settings);
    if (state === "met") met += 1;
    else if (state === "late") late += 1;
    else if (state === "open_overdue") openOverdue += 1;
    else open += 1;
    if (lateMs > 0) worst.push({ code: r.code, hours: Math.round((lateMs / HOUR_MS) * 10) / 10, open: state === "open_overdue" });
  }
  worst.sort((a, b) => b.hours - a.hours);
  return { met, late, openOverdue, open, rate: ratio(met, met + late + openOverdue), worst: worst.slice(0, 10) };
}

/* ───────────── القطع بلا سعر ───────────── */

export interface UnpricedGroup {
  system: string;
  systemName: string;
  parts: { part_key: string; name: string; grades: string[] }[];
}

/** كل قطعة منشورة × جودة بلا سعر عام (بلا صف أو بسعر فارغ) */
export function unpricedParts(
  types: readonly { key: string; name: string; system: string | null; published: boolean }[],
  systems: readonly { key: string; name: string }[],
  grades: readonly { key: string; name: string }[],
  prices: readonly { item_ref: string; grade: string | null; generation_id: string | null; price: number | null }[],
): UnpricedGroup[] {
  const priced = new Set(prices.filter((p) => p.generation_id === null && p.price !== null).map((p) => `${p.item_ref}|${p.grade ?? ""}`));
  const out = new Map<string, UnpricedGroup>();
  for (const s of systems) out.set(s.key, { system: s.key, systemName: s.name, parts: [] });
  for (const t of types) {
    if (!t.published || t.system === null) continue;
    const missing = grades.filter((g) => !priced.has(`${t.key}|${g.key}`)).map((g) => g.name);
    if (missing.length === 0) continue;
    out.get(t.system)?.parts.push({ part_key: t.key, name: t.name, grades: missing });
  }
  return [...out.values()].filter((g) => g.parts.length > 0);
}

/* ───────────── الطلب المفقود ───────────── */

export interface DemandRow {
  oem_number: string;
  part_name: string;
  make: string;
  model: string;
  city_name: string;
  search_text: string | null;
  reason: string;
  created_at: string;
}

export interface DemandGroup {
  key: string;
  title: string;
  oem: string;
  isVehicle: boolean;
  count: number;
  cities: string[];
  reasons: string[];
  latest: string;
}

export const DEMAND_REASONS: Readonly<Record<string, string>> = {
  no_result: "بحث بلا نتيجة",
  unavailable: "غير متوفرة",
  removed_item: "بند أُزيل",
  out_of_scope: "خارج النطاق",
  other: "أخرى",
};

/** تجميع الطلب المفقود: برقم القطعة، أو باسمها، أو بنص البحث حين لا قطعة (نفس منطق الصفحة القديمة) */
export function groupDemand(rows: readonly DemandRow[], normalize: (text: string) => string = (t) => t.trim().toLowerCase()): DemandGroup[] {
  const map = new Map<string, DemandGroup & { citySet: Set<string>; reasonSet: Set<string> }>();
  for (const e of rows) {
    const isVehicle = !e.oem_number && !e.part_name && Boolean(e.search_text);
    const key = e.oem_number || e.part_name || `vehicle:${normalize(e.search_text ?? "")}`;
    const hit = map.get(key);
    if (hit) {
      hit.count += 1;
      if (e.city_name) hit.citySet.add(e.city_name);
      hit.reasonSet.add(e.reason);
      if (e.created_at > hit.latest) hit.latest = e.created_at;
    } else {
      map.set(key, {
        key,
        title: e.part_name || e.search_text || "—",
        oem: e.oem_number,
        isVehicle,
        count: 1,
        cities: [],
        reasons: [],
        latest: e.created_at,
        citySet: new Set(e.city_name ? [e.city_name] : []),
        reasonSet: new Set([e.reason]),
      });
    }
  }
  return [...map.values()]
    .map(({ citySet, reasonSet, ...g }) => ({ ...g, cities: [...citySet], reasons: [...reasonSet].map((r) => DEMAND_REASONS[r] ?? r) }))
    .sort((a, b) => b.count - a.count || (a.latest < b.latest ? 1 : -1));
}

/* ───────────── التقييمات والمطابقة ───────────── */

export interface ReviewInput {
  part_rating: number | null;
  packing_rating: number | null;
  delivery_rating: number | null;
  matched: boolean | null;
  used_at: string | null;
}

export interface ReviewsSummary {
  count: number;
  part: number | null;
  packing: number | null;
  delivery: number | null;
  /** الأبعاد الثلاثة معاً */
  overall: number | null;
  matchedYes: number;
  matchedNo: number;
  matchRate: number | null;
  /** التوزيع 1..5 لتقييم القطعة */
  distribution: number[];
}

function avg(values: (number | null)[]): number | null {
  const v = values.filter((x): x is number => x !== null);
  return v.length === 0 ? null : Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10;
}

export function reviewsSummary(reviews: readonly ReviewInput[]): ReviewsSummary {
  const used = reviews.filter((r) => r.used_at !== null);
  const distribution = [0, 0, 0, 0, 0];
  for (const r of used) if (r.part_rating !== null && r.part_rating >= 1 && r.part_rating <= 5) distribution[r.part_rating - 1] += 1;
  const matchedYes = used.filter((r) => r.matched === true).length;
  const matchedNo = used.filter((r) => r.matched === false).length;
  return {
    count: used.length,
    part: avg(used.map((r) => r.part_rating)),
    packing: avg(used.map((r) => r.packing_rating)),
    delivery: avg(used.map((r) => r.delivery_rating)),
    overall: avg(used.flatMap((r) => [r.part_rating, r.packing_rating, r.delivery_rating])),
    matchedYes,
    matchedNo,
    matchRate: ratio(matchedYes, matchedYes + matchedNo),
    distribution,
  };
}

/* ───────────── ضريبة القيمة المضافة: حد التسجيل الإلزامي ───────────── */

/** 375,000 ريال بالهللة */
export const VAT_THRESHOLD_HALALAS = 37_500_000;
/** التنبيه للقائد عند 80% */
export const VAT_ALERT_RATIO = 0.8;

export interface VatMeter {
  months: { month: string; net: number }[];
  total: number;
  ratio: number;
  level: "ok" | "alert" | "over";
  threshold: number;
  remaining: number;
  /** أول يوم في نافذة الـ12 شهراً */
  since: string;
}

export function monthKeyOf(at: Instant): string {
  return riyadhDate(at).slice(0, 7);
}

/** آخر 12 شهراً (منها الشهر الجاري) كاملة، من أول الشهر قبل 11 شهراً */
export function lastTwelveMonths(now: Instant): string[] {
  const [y, m] = riyadhDate(now).split("-").map(Number);
  const out: string[] = [];
  for (let i = 11; i >= 0; i -= 1) {
    const idx = y * 12 + (m - 1) - i;
    out.push(`${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`);
  }
  return out;
}

export function vatMeter(payments: readonly Pick<ReportPayment, "kind" | "amount" | "at">[], now: Instant, threshold: number = VAT_THRESHOLD_HALALAS): VatMeter {
  const months = lastTwelveMonths(now);
  const by = new Map<string, number>(months.map((m) => [m, 0]));
  for (const p of payments) {
    const key = monthKeyOf(p.at);
    if (by.has(key)) by.set(key, (by.get(key) ?? 0) + (p.kind === "refund" ? -p.amount : p.amount));
  }
  const total = [...by.values()].reduce((a, b) => a + b, 0);
  const r = threshold > 0 ? total / threshold : 0;
  return {
    months: months.map((m) => ({ month: m, net: by.get(m) ?? 0 })),
    total,
    ratio: r,
    level: r >= 1 ? "over" : r >= VAT_ALERT_RATIO ? "alert" : "ok",
    threshold,
    remaining: Math.max(0, threshold - total),
    since: `${months[0]}-01`,
  };
}

/* ───────────── الشحن (6.7) ───────────── */

export interface ShipRow {
  id: string;
  request_id: string | null;
  kind: string;
  origin_id: string;
  carrier_id: string | null;
  lane: "parcel" | "freight";
  status: string;
  created_at: string;
  picked_up_at: string | null;
  delivered_at: string | null;
}

export interface ReturnRow {
  request_id: string;
  type: "withdrawal" | "our_error" | "transit_damage" | "warranty";
  status: string;
}

export interface ShippingNames {
  cities: ReadonlyMap<string, string>;
  carriers: ReadonlyMap<string, string>;
  origins: ReadonlyMap<string, string>;
}

export interface DeliveryDaysRow {
  carrier: string;
  city: string;
  count: number;
  avgDays: number;
  minDays: number;
  maxDays: number;
}

export interface ShippingSummary {
  shipments: number;
  byCity: Bucket[];
  byCarrier: Bucket[];
  byLane: Bucket[];
  byOrigin: Bucket[];
  delivery: DeliveryDaysRow[];
  /** الوعد مقابل الفعلي بأيام العمل */
  promise: { measured: number; kept: number; broken: number; rate: number | null; avgPromise: number | null; avgActual: number | null };
  /** تعويض التأخير إن فُعّل: عدد المكسورة × المبلغ */
  lateCreditTotal: number | null;
  rates: { delivered: number; failed: number; returned: number; lost: number; damage: number; returns: number; failedRate: number | null; damageRate: number | null; returnRate: number | null };
  /** رسوم الشحن المحصّلة، والتكلفة الفعلية للقائد وحده (null = غير مرئية) */
  fees: { collected: number; shipmentsWithFee: number; cost: number | null; costed: number | null };
  /** من الدفع لاستلام الناقل لكل مصدر، ونسبة ما سُلّم يوم دفعه */
  handoff: { origin: string; count: number; avgHours: number; sameDay: number; sameDayRate: number | null }[];
  /** التحويل حسب طريقة الاستلام */
  conversion: { key: string; label: string; submitted: number; paid: number; rate: number | null }[];
  cancelledAfterPayment: number;
}

export const FULFILLMENT_NAMES: Readonly<Record<string, string>> = { fit: "تركيب في المركز", pickup: "استلام من المركز", ship: "توصيل للمدن", local: "توصيل داخل حائل" };

function bucketsOf(counts: Map<string, number>, name: (key: string) => string): Bucket[] {
  return [...counts.entries()].map(([key, count]) => ({ key, label: name(key), count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "ar"));
}

function bump(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

export function shippingSummary(input: {
  requests: readonly ReportRequest[];
  shipments: readonly ShipRow[];
  returns: readonly ReturnRow[];
  costs: ReadonlyMap<string, number> | null;
  names: ShippingNames;
  calendar: WorkingCalendar;
  lateCredit: { enabled: boolean; amount: number | null } | null;
}): ShippingSummary {
  const { requests, shipments, returns, costs, names, calendar } = input;
  const reqById = new Map(requests.map((r) => [r.id, r]));
  const customer = shipments.filter((s) => s.kind === "customer");
  const city = new Map<string, number>();
  const carrier = new Map<string, number>();
  const lane = new Map<string, number>();
  const origin = new Map<string, number>();
  for (const s of customer) {
    const req = s.request_id ? reqById.get(s.request_id) : undefined;
    bump(city, req?.city_id ?? "none");
    bump(carrier, s.carrier_id ?? "none");
    bump(lane, s.lane);
    bump(origin, s.origin_id);
  }

  const pair = new Map<string, number[]>();
  for (const s of customer) {
    if (!s.delivered_at) continue;
    const start = s.picked_up_at ?? s.created_at;
    const days = Math.max(0, Math.round((toMs(s.delivered_at) - toMs(start)) / DAY_MS));
    const req = s.request_id ? reqById.get(s.request_id) : undefined;
    const key = `${s.carrier_id ?? "none"}|${req?.city_id ?? "none"}`;
    pair.set(key, [...(pair.get(key) ?? []), days]);
  }
  const delivery: DeliveryDaysRow[] = [...pair.entries()]
    .map(([key, list]) => {
      const [c, ct] = key.split("|");
      return {
        carrier: names.carriers.get(c) ?? "بلا ناقل",
        city: names.cities.get(ct) ?? "بلا مدينة",
        count: list.length,
        avgDays: Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10,
        minDays: Math.min(...list),
        maxDays: Math.max(...list),
      };
    })
    .sort((a, b) => b.count - a.count);

  // الوعد مقابل الفعلي بأيام العمل: من الدفع إلى التسليم
  const measuredReqs = requests.filter((r) => r.fulfillment === "ship" && r.paid_at && r.delivered_at && r.promise_days_max !== null);
  let kept = 0;
  let promiseSum = 0;
  let actualSum = 0;
  for (const r of measuredReqs) {
    const actual = countWorkingDays(r.paid_at as string, r.delivered_at as string, calendar);
    promiseSum += r.promise_days_max as number;
    actualSum += actual;
    if (actual <= (r.promise_days_max as number)) kept += 1;
  }
  const broken = measuredReqs.length - kept;
  const credit = input.lateCredit;

  const delivered = customer.filter((s) => s.status === "delivered").length;
  const failed = customer.filter((s) => s.status === "failed").length;
  const returnedShip = customer.filter((s) => s.status === "returned").length;
  const lost = customer.filter((s) => s.status === "lost").length;
  const damage = returns.filter((r) => r.type === "transit_damage").length;

  const shipFeeReqs = requests.filter((r) => r.fulfillment === "ship" && r.shipping_fee !== null && r.paid_at !== null);
  const collected = shipFeeReqs.reduce((a, r) => a + (r.shipping_fee ?? 0), 0);
  let cost: number | null = null;
  let costed: number | null = null;
  if (costs) {
    cost = 0;
    costed = 0;
    for (const s of customer) {
      const c = costs.get(s.id);
      if (c !== undefined) {
        cost += c;
        costed += 1;
      }
    }
  }

  const handoffByOrigin = new Map<string, { hours: number[]; same: number }>();
  for (const s of customer) {
    const req = s.request_id ? reqById.get(s.request_id) : undefined;
    if (!req?.paid_at || !s.picked_up_at) continue;
    const bucket = handoffByOrigin.get(s.origin_id) ?? { hours: [], same: 0 };
    bucket.hours.push(Math.max(0, (toMs(s.picked_up_at) - toMs(req.paid_at)) / HOUR_MS));
    if (riyadhDate(s.picked_up_at) === riyadhDate(req.paid_at)) bucket.same += 1;
    handoffByOrigin.set(s.origin_id, bucket);
  }

  const conv = new Map<string, { submitted: number; paid: number }>();
  for (const r of requests) {
    if (r.fulfillment === null) continue;
    const c = conv.get(r.fulfillment) ?? { submitted: 0, paid: 0 };
    c.submitted += 1;
    if (r.paid_at) c.paid += 1;
    conv.set(r.fulfillment, c);
  }

  return {
    shipments: customer.length,
    byCity: bucketsOf(city, (k) => names.cities.get(k) ?? "بلا مدينة"),
    byCarrier: bucketsOf(carrier, (k) => names.carriers.get(k) ?? "بلا ناقل"),
    byLane: bucketsOf(lane, (k) => (k === "freight" ? "نقل مدن" : "طرد")),
    byOrigin: bucketsOf(origin, (k) => names.origins.get(k) ?? "مصدر غير معروف"),
    delivery,
    promise: {
      measured: measuredReqs.length,
      kept,
      broken,
      rate: ratio(kept, measuredReqs.length),
      avgPromise: measuredReqs.length ? Math.round((promiseSum / measuredReqs.length) * 10) / 10 : null,
      avgActual: measuredReqs.length ? Math.round((actualSum / measuredReqs.length) * 10) / 10 : null,
    },
    lateCreditTotal: credit?.enabled && credit.amount !== null ? broken * credit.amount : null,
    rates: {
      delivered,
      failed: failed + lost,
      returned: returnedShip,
      lost,
      damage,
      returns: returns.length,
      failedRate: ratio(failed + lost, customer.length),
      damageRate: ratio(damage, delivered),
      returnRate: ratio(returns.length, delivered),
    },
    fees: { collected, shipmentsWithFee: shipFeeReqs.length, cost, costed },
    handoff: [...handoffByOrigin.entries()]
      .map(([o, b]) => ({
        origin: names.origins.get(o) ?? "مصدر غير معروف",
        count: b.hours.length,
        avgHours: Math.round((b.hours.reduce((a, c) => a + c, 0) / b.hours.length) * 10) / 10,
        sameDay: b.same,
        sameDayRate: ratio(b.same, b.hours.length),
      }))
      .sort((a, b) => b.count - a.count),
    conversion: Object.keys(FULFILLMENT_NAMES)
      .filter((k) => conv.has(k))
      .map((k) => {
        const c = conv.get(k) as { submitted: number; paid: number };
        return { key: k, label: FULFILLMENT_NAMES[k], submitted: c.submitted, paid: c.paid, rate: ratio(c.paid, c.submitted) };
      }),
    cancelledAfterPayment: requests.filter((r) => r.cancelled_at !== null && r.paid_at !== null).length,
  };
}

/* ───────────── التنسيق ───────────── */

/** «37.5%» أو «—» */
export function percentOf(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const p = Math.round(value * 1000) / 10;
  return `${Number.isInteger(p) ? p : p.toFixed(1)}%`;
}

export function weekdayShort(date: string): string {
  return ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"][weekdayOf(date)] ?? "";
}

/* ───────────── CSV ───────────── */

export const CSV_BOM = "\uFEFF";

/** خلية آمنة: اقتباس عند الفاصلة والسطر والاقتباس، ومنع تفسير الصيغ في Excel (= + - @)، والعدد السالب يبقى رقماً */
export function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "string" ? value : String(value);
  if (typeof value === "string") text = guardCsvFormula(text);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** ملف CSV بـUTF-8 مع علامة BOM ليفتحه Excel بالعربية صحيحاً */
export function toCsv(headers: readonly string[], rows: readonly (readonly (string | number | boolean | null | undefined)[])[]): string {
  const lines = [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))];
  return `${CSV_BOM}${lines.join("\r\n")}\r\n`;
}

/** المبلغ بالريال لخلية CSV: «125.5» بلا فواصل آلاف */
export function sarCell(halalas: number | null | undefined): string {
  if (halalas === null || halalas === undefined) return "";
  return (halalas / 100).toFixed(2);
}
