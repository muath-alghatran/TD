/**
 * قراءات «اليوم» والمواعيد والبحث على القاعدة المحلية (PGlite بنفس الترحيلات وبيانات الاختبار): حجز بخدمتين
 * و«أخرى» من عميل يظهر في طابور وعد 12 ساعة وعداد «جديد» و«بانتظار الاعتماد»، وموعده المقترح في المواعيد
 * بمجموعتيه، وبحث رمز الطلب والجوال، والجوال مخفي لمن لا يملك view_full_phone، وقراءات القائد وحده.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildSearchQuery } from "@/components/admin/shell/search";
import { localExecutorFor } from "@/lib/db/exec";
import type { Actor } from "@/lib/db/exec/types";
import { LOCAL_STAFF, LOCAL_TEST_PHONES, authPhone, localLeaderActor, localTestUserId, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { addCalendarDays, riyadhDate, weekdayOf } from "@/lib/domain/working-hours";
import { loadAppointments, normalizeDateParam } from "./appointments";
import { searchCustomers, searchOrders, searchParts } from "./search";
import { loadBellItems, loadToday, requestsVersionOf } from "./today";

const LEADER = localLeaderActor();
const staffActor = (username: string): Actor => {
  const s = LOCAL_STAFF.find((x) => x.username === username)!;
  return { role: "authenticated", sub: s.id, aal: "aal1", email: staffEmail(s.username) };
};
const SUPERVISOR = staffActor("supervisor");
const SUPERVISOR2 = staffActor("supervisor2");
const PHONE = LOCAL_TEST_PHONES[6];
const CUSTOMER: Actor = { role: "authenticated", sub: localTestUserId(PHONE)!, phone: authPhone(PHONE) };

const FULL = { role: "supervisor", permissions: ["view_full_phone", "approve"] };
const MASKED = { role: "supervisor", permissions: ["approve"] };

let code = "";
let slotDate = "";

beforeAll(async () => {
  await localDb();
  let d = addCalendarDays(riyadhDate(Date.now()), 2);
  while (weekdayOf(d) === 5) d = addCalendarDays(d, 1);
  slotDate = d;
  const customer = localExecutorFor(CUSTOMER);
  await customer.rpc("ensure_customer", { p_name: "عميل الربط" });
  const order = await customer.rpc("submit_order", {
    payload: {
      idempotency_key: `today-test-${Date.now()}`,
      kind: "booking",
      service_key: "alignment",
      service_label: "ميزان أذرعة بالكمبيوتر",
      services: [
        { service_slug: "alignment", label: "ميزان أذرعة بالكمبيوتر" },
        { service_slug: "battery", label: "بطارية" },
        { service_slug: null, label: "أخرى" },
      ],
      problem_text: "صوت طقطقة من الأمام",
      slot_date: slotDate,
      slot_time: "10:00",
      consent: { order_messages: true, text: "أوافق" },
    },
  });
  code = order.code;
}, 120_000);

afterAll(async () => {
  await resetLocalDb();
});

describe("اليوم", () => {
  it("الحجز بخدمتين و«أخرى» يظهر في طابور الرد والعدادات", async () => {
    const data = await loadToday(localExecutorFor(SUPERVISOR), SUPERVISOR_FACTS);
    expect(data.leader).toBe(false);
    const item = data.queue.find((q) => q.code === code);
    expect(item).toBeDefined();
    expect(item?.queue).toBe("reply");
    expect(item?.clock.paused).toBe(false);
    expect(data.counters.new).toBeGreaterThanOrEqual(1);
    // قبل الاعتماد: إما بانتظار الاعتماد أو بانتظار التسعير (بند بلا سعر)، وفي واحد منهما فقط
    expect(data.counters.awaiting_approval + data.counters.awaiting_pricing).toBeGreaterThanOrEqual(1);
    expect(data.counters.appointments_today).toBe(0);
  });

  it("القائد يرى طلبات التسعير، والمشرف لا", async () => {
    const leader = await loadToday(localExecutorFor(LEADER), { role: "leader", permissions: [] });
    expect(leader.leader).toBe(true);
    const sup = await loadToday(localExecutorFor(SUPERVISOR), SUPERVISOR_FACTS);
    expect(sup.alerts.some((a) => a.kind === "price_request" || a.kind === "discount_request")).toBe(false);
  });

  it("نسخة الاستطلاع تتغير بتغير الطلبات، وقائمة الجرس فيها الطلب الجديد", async () => {
    const v = await requestsVersionOf(localExecutorFor(SUPERVISOR));
    expect(v.startsWith("0:")).toBe(false);
    const bell = await loadBellItems(localExecutorFor(SUPERVISOR), SUPERVISOR_FACTS);
    expect(bell.items.some((i) => i.kind === "new_order" && i.title.includes(code))).toBe(true);
    expect(typeof bell.quiet).toBe("boolean");
  });
});

const SUPERVISOR_FACTS = { role: "supervisor", permissions: ["approve", "view_full_phone"] };

describe("المواعيد", () => {
  it("الموعد المقترح يظهر في يومه بمجموعتي الميزان والكهرباء، والجوال مخفي بلا الصلاحية", async () => {
    const day = await loadAppointments(localExecutorFor(SUPERVISOR2), { view: "day", date: slotDate }, MASKED);
    const slot = day.slots.find((s) => s.code === code);
    expect(slot).toMatchObject({ time: "10:00", approved: false, groups: ["alignment", "electrical"] });
    expect(slot?.services).toEqual(["ميزان أذرعة بالكمبيوتر", "بطارية", "أخرى"]);
    expect(slot?.customer_phone).toMatch(/^•+\d{3}$/);
    expect(day.times).toContain("10:00");
    expect(day.days[0].closed).toBe(false);

    const full = await loadAppointments(localExecutorFor(SUPERVISOR), { view: "day", date: slotDate }, FULL);
    expect(full.slots.find((s) => s.code === code)?.customer_phone).toMatch(/^05\d{8}$/);

    const week = await loadAppointments(localExecutorFor(SUPERVISOR), { view: "week", date: slotDate }, FULL);
    expect(week.days).toHaveLength(7);
    expect(week.slots.some((s) => s.code === code)).toBe(true);
  });

  it("الجمعة مقفل، والتاريخ الفاسد يرجع لليوم", async () => {
    let friday = riyadhDate(Date.now());
    while (weekdayOf(friday) !== 5) friday = addCalendarDays(friday, 1);
    const data = await loadAppointments(localExecutorFor(SUPERVISOR), { view: "day", date: friday }, FULL);
    expect(data.days[0].closed).toBe(true);
    expect(normalizeDateParam("2026-02-31", "2026-12-22")).toBe("2026-12-22");
    expect(normalizeDateParam("x", "2026-12-22")).toBe("2026-12-22");
  });
});

describe("البحث الشامل", () => {
  it("رمز الطلب، وجوال العميل الكامل، والجوال مخفي بلا الصلاحية، والجزئي لا يعمل بلا الصلاحية", async () => {
    const sup = localExecutorFor(SUPERVISOR);
    const byCode = await searchOrders(sup, buildSearchQuery(code), FULL);
    expect(byCode).toHaveLength(1);
    expect(byCode[0].href).toBe(`/orders/${code}`);
    expect(byCode[0].subtitle).toContain(PHONE);

    const byNumber = await searchOrders(sup, buildSearchQuery(code.replace("TD-", "").replace(/^0+/, "")), FULL);
    expect(byNumber.some((r) => r.title.startsWith(code))).toBe(true);

    const byPhone = await searchOrders(sup, buildSearchQuery(PHONE), MASKED);
    expect(byPhone.some((r) => r.title.startsWith(code))).toBe(true);
    expect(byPhone[0].subtitle).not.toContain(PHONE);

    expect(await searchOrders(sup, buildSearchQuery(PHONE.slice(-5)), MASKED)).toEqual([]);
    expect((await searchOrders(sup, buildSearchQuery(PHONE.slice(-5)), FULL)).some((r) => r.title.startsWith(code))).toBe(true);

    const customers = await searchCustomers(sup, buildSearchQuery(PHONE), MASKED);
    expect(customers[0]?.href).toMatch(/^\/customers\//);
    expect(customers[0]?.subtitle).not.toContain(PHONE);
  });

  it("القطع: القائد لأسعار القطعة، ومن يملك edit_catalog للكتالوج، وغيرهما لا شيء", async () => {
    const q = buildSearchQuery("دينمو");
    const leader = await searchParts(localExecutorFor(LEADER), q, { role: "leader", permissions: [] });
    expect(leader.length).toBeGreaterThan(0);
    expect(leader[0].href.startsWith("/prices/parts/")).toBe(true);
    const cat = await searchParts(localExecutorFor(SUPERVISOR), q, { role: "supervisor", permissions: ["edit_catalog"] });
    expect(cat[0]?.href.startsWith("/catalog")).toBe(true);
    expect(await searchParts(localExecutorFor(SUPERVISOR2), q, MASKED)).toEqual([]);
  });
});
