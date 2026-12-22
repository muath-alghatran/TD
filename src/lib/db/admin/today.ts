import "server-only";
/**
 * قراءات شاشة «اليوم» (برومت v3.0 §5.2) بجلسة الموظف عبر المنفّذ: كل شيء يُحسب وقت القراءة (الملحق ب
 * 9.1: لا مهام مجدولة) من requests وrequest_services وshipments وreturns وطلبات التسعير والخصم، والحسابات
 * في src/components/admin/today/model.ts. RLS تقصر الصفوف على من يحق له، والجوال لا يدخل هذه الشاشة.
 */
import { deadlineSettingsFrom } from "@/components/requests/reply-promise";
import { ACTIVE_SHIPMENT_STATUSES, attentionAlerts, buildCounters, buildQueues, groupsOf, promiseAlerts, returnAlerts, shipmentAlerts, slotOf, sortAlerts, sortSlots, versionOf, type TodayRequestInput } from "@/components/admin/today/model";
import type { BellItem, TodayAlert, TodayData, TodaySlot } from "@/components/admin/today/types";
import { DEFAULT_QUIET_HOURS, isQuietTime, type DeadlineSettings, type QuietHours } from "@/lib/domain/deadlines";
import { riyadhDate } from "@/lib/domain/working-hours";
import { eq, inList, isNull, neq, type Executor } from "../exec/types";
import type { RequestsRow, SettingValues } from "../types";

const REQUEST_COLUMNS = [
  "id",
  "code",
  "kind",
  "stage",
  "payment_status",
  "payment_type",
  "customer_name",
  "vehicle_label",
  "service_label",
  "submitted_at",
  "paused_ms",
  "awaiting_since",
  "payment_link_sent_at",
  "needs_attention",
  "paid_at",
  "promise_days_max",
  "fulfillment",
] as const satisfies readonly (keyof RequestsRow)[];

/** إعدادات اللوحة التي تحتاجها «اليوم» والمواعيد */
export interface AdminClockSettings {
  deadline: DeadlineSettings;
  slot_capacity: SettingValues["slot_capacity"];
  quiet_hours: QuietHours;
  stale_shipment_days: number;
  holidays: SettingValues["holidays"];
  hours: SettingValues["hours"];
}

/** الإعدادات من جدول settings (الموظف يقرأها كلها بـRLS)، والناقص بقيمه الافتراضية في المجال */
export async function loadClockSettings(db: Executor): Promise<AdminClockSettings> {
  const rows = await db.select("settings", {
    columns: ["key", "value"],
    filters: [inList("key", ["hours", "holidays", "seasons", "reply_window_hours", "payment_window_hours", "outside_hours_offset_hours", "slot_capacity", "quiet_hours", "stale_shipment_days"])],
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const hours = (map.get("hours") as SettingValues["hours"] | undefined) ?? { closed_weekdays: [5], periods: [] };
  const holidays = (map.get("holidays") as SettingValues["holidays"] | undefined) ?? [];
  const deadline = deadlineSettingsFrom({
    hours,
    holidays,
    seasons: (map.get("seasons") as SettingValues["seasons"] | undefined) ?? [],
    reply_window_hours: map.get("reply_window_hours") as number | undefined,
    payment_window_hours: map.get("payment_window_hours") as number | undefined,
    outside_hours_offset_hours: map.get("outside_hours_offset_hours") as number | undefined,
  });
  return {
    deadline,
    hours,
    holidays,
    slot_capacity: (map.get("slot_capacity") as SettingValues["slot_capacity"] | undefined) ?? {},
    quiet_hours: (map.get("quiet_hours") as QuietHours | undefined) ?? DEFAULT_QUIET_HOURS,
    stale_shipment_days: (map.get("stale_shipment_days") as number | undefined) ?? 3,
  };
}

/** تخصص كل خدمة (slug ← alignment | electrical) */
export async function loadSpecialties(db: Executor): Promise<Map<string, string>> {
  const rows = await db.select("services", { columns: ["slug", "specialty"] });
  return new Map(rows.map((r) => [r.slug, r.specialty]));
}

/** نسخة جدول الطلبات للاستطلاع المحلي: العدد وأحدث تحديث */
export async function requestsVersionOf(db: Executor): Promise<string> {
  const [count, latest] = await Promise.all([
    db.count("requests"),
    db.selectOne("requests", { columns: ["updated_at"], order: [{ column: "updated_at", ascending: false }] }),
  ]);
  return versionOf(count, latest?.updated_at ?? null);
}

/** مواعيد يوم بعينه (المعتمدة والمقترحة) بخدماتها ومجموعاتها */
export async function loadSlotsBetween(
  db: Executor,
  from: string,
  to: string,
  opts: { fullPhone: boolean },
): Promise<TodaySlot[]> {
  const columns = ["id", "code", "kind", "stage", "customer_name", "customer_phone", "vehicle_label", "service_label", "problem_text", "slot_date", "slot_time", "approved_date", "approved_time"] as const;
  const dates: string[] = [];
  for (let d = from; d <= to; d = nextDay(d)) dates.push(d);
  if (dates.length === 0) return [];
  const [byApproved, byProposed] = await Promise.all([
    db.select("requests", { columns, filters: [inList("approved_date", dates), neq("stage", "cancelled")] }),
    db.select("requests", { columns, filters: [inList("slot_date", dates), isNull("approved_date"), neq("stage", "cancelled")] }),
  ]);
  const requests = [...byApproved, ...byProposed];
  if (requests.length === 0) return [];
  const [services, specialties] = await Promise.all([
    db.select("request_services", { columns: ["request_id", "sort", "service_slug", "label"], filters: [inList("request_id", requests.map((r) => r.id))], order: [{ column: "sort" }] }),
    loadSpecialties(db),
  ]);
  const byRequest = new Map<string, typeof services>();
  for (const s of services) byRequest.set(s.request_id, [...(byRequest.get(s.request_id) ?? []), s]);
  const slots: TodaySlot[] = [];
  for (const r of requests) {
    const slot = slotOf(r);
    if (!slot || slot.date < from || slot.date > to) continue;
    const own = byRequest.get(r.id) ?? [];
    slots.push({
      id: r.id,
      code: r.code,
      kind: r.kind,
      stage: r.stage,
      time: slot.time,
      date: slot.date,
      approved: slot.approved,
      customer_name: r.customer_name,
      customer_phone: opts.fullPhone ? r.customer_phone : maskLast3(r.customer_phone),
      vehicle_label: r.vehicle_label,
      service_label: r.service_label,
      services: own.map((s) => s.label),
      problem_text: r.problem_text,
      groups: groupsOf(r.kind, own.map((s) => (s.service_slug ? specialties.get(s.service_slug) : null))),
    });
  }
  return sortSlots(slots);
}

function maskLast3(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length < 4 ? "•".repeat(digits.length) : `${"•".repeat(digits.length - 3)}${digits.slice(-3)}`;
}

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** «اليوم» كاملة لجلسة الموظف */
export async function loadToday(db: Executor, staff: { role: string; permissions: readonly string[] }, now: number = Date.now()): Promise<TodayData> {
  const leader = staff.role === "leader";
  const today = riyadhDate(now);
  const settings = await loadClockSettings(db);

  const [open, pricing, shipments, returns, todaySlots] = await Promise.all([
    db.select("requests", { columns: REQUEST_COLUMNS, filters: [neq("stage", "delivered"), neq("stage", "cancelled")] }),
    db.select("price_requests", { columns: ["request_id"], filters: [eq("status", "open")] }),
    db.select("shipments", {
      columns: ["id", "request_id", "tracking_number", "status", "status_at", "last_checked_at", "expected_at", "created_at", "picked_up_at"],
      filters: [inList("status", ACTIVE_SHIPMENT_STATUSES)],
    }),
    db.select("returns", { columns: ["id", "request_id", "type", "status"], filters: [inList("status", ["submitted", "approved", "received", "inspected"])] }),
    loadSlotsBetween(db, today, today, { fullPhone: false }),
  ]);

  const rows: TodayRequestInput[] = open;
  const pricingIds = new Set(pricing.map((p) => p.request_id));
  const nowIso = new Date(now).toISOString();
  const counters = buildCounters(rows, pricingIds, todaySlots.length, now, settings.deadline);
  const { queue, expired } = buildQueues(rows, pricingIds, now, settings.deadline);

  // رموز الطلبات للشحنات والإرجاع (قد تكون لطلبات مسلَّمة خارج المفتوحة)
  const codes = new Map(rows.map((r) => [r.id, r.code]));
  const missing = [...new Set([...shipments.map((s) => s.request_id), ...returns.map((r) => r.request_id)].filter((id): id is string => !!id && !codes.has(id)))];
  if (missing.length > 0) {
    for (const r of await db.select("requests", { columns: ["id", "code"], filters: [inList("id", missing)] })) codes.set(r.id, r.code);
  }
  const pickedUp = new Map(shipments.filter((s) => s.request_id).map((s) => [s.request_id as string, s.picked_up_at]));

  const alerts: TodayAlert[] = [
    ...promiseAlerts(rows, pickedUp, now, settings.deadline),
    ...shipmentAlerts(
      shipments.map((s) => ({ ...s, request_code: s.request_id ? (codes.get(s.request_id) ?? null) : null })),
      now,
      settings.stale_shipment_days,
      settings.deadline,
    ),
    ...returnAlerts(returns.map((r) => ({ ...r, request_code: codes.get(r.request_id) ?? null }))),
    ...attentionAlerts(rows),
  ];

  if (leader) {
    const [prices, discounts] = await Promise.all([
      db.count("price_requests", [eq("status", "open")]),
      db.select("discount_requests", { columns: ["id", "request_id", "amount", "percent", "reason"], filters: [eq("status", "open")] }),
    ]);
    if (prices > 0) {
      alerts.push({ id: "price_requests", kind: "price_request", title: `${prices.toLocaleString("en-US")} طلب تسعير ينتظرك`, detail: "بنود بلا سعر عند المشرف", href: "/prices", hot: true });
    }
    const discountCodes = new Map<string, string>();
    const ids = discounts.map((d) => d.request_id).filter((id) => !codes.has(id));
    if (ids.length > 0) for (const r of await db.select("requests", { columns: ["id", "code"], filters: [inList("id", ids)] })) discountCodes.set(r.id, r.code);
    for (const d of discounts) {
      const code = codes.get(d.request_id) ?? discountCodes.get(d.request_id);
      if (!code) continue;
      alerts.push({
        id: `discount:${d.id}`,
        kind: "discount_request",
        title: `طلب خصم: ${code}`,
        detail: d.reason,
        href: `/orders/${encodeURIComponent(code)}`,
        hot: true,
      });
    }
  }

  return { now: nowIso, leader, counters, queue, expired, slots: todaySlots, alerts: sortAlerts(alerts) };
}

/**
 * قائمة الجرس: الطلبات الجديدة قبل الاعتماد (آخر 24 ساعة)، وتنبيهات «اليوم» الساخنة، وللقائد طلبات التسعير
 * والخصم. المعرّفات ثابتة: يرن الجرس لما يظهر معرّف جديد فقط.
 */
export async function loadBellItems(db: Executor, staff: { role: string; permissions: readonly string[] }, now: number = Date.now()): Promise<{ items: BellItem[]; quiet: boolean }> {
  const since = new Date(now - 24 * 3_600_000).toISOString();
  const [today, fresh, settings] = await Promise.all([
    loadToday(db, staff, now),
    db.select("requests", {
      columns: ["id", "code", "kind", "service_label", "customer_name", "submitted_at", "stage"],
      filters: [eq("stage", "requested"), { column: "submitted_at", op: "gte", value: since }],
      order: [{ column: "submitted_at", ascending: false }],
      limit: 20,
    }),
    loadClockSettings(db),
  ]);
  const items: BellItem[] = fresh.map((r) => ({
    id: `order:${r.id}`,
    kind: "new_order",
    title: `طلب جديد ${r.code}`,
    body: `${r.service_label}، ${r.customer_name}`,
    href: `/orders/${encodeURIComponent(r.code)}`,
    at: r.submitted_at,
  }));
  const kindOf: Partial<Record<TodayAlert["kind"], BellItem["kind"]>> = {
    promise_risk: "promise_risk",
    promise_broken: "promise_risk",
    price_request: "price_request",
    discount_request: "discount_request",
    shipment_late: "shipment_review",
    return_damage: "return_damage",
  };
  for (const a of today.alerts) {
    const kind = kindOf[a.kind];
    if (!kind) continue;
    items.push({ id: a.id, kind, title: a.title, body: a.detail, href: a.href, at: today.now });
  }
  return { items, quiet: isQuietTime(now, settings.quiet_hours) };
}
