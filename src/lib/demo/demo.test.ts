import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEMO_CODE,
  addRequests,
  approveRequest,
  cancelRequest,
  confirmPayment,
  createRequest,
  isValidPhone,
  listRequests,
  normalizePhone,
  phoneToWhatsApp,
  readPriceOverrides,
  readUser,
  requestProgress,
  resetDemo,
  resolvePrice,
  sampleRequests,
  setPrice,
  setStage,
  signIn,
  signOut,
  updateRequest,
} from "./index";
import type { NewRequest } from "./types";

/** localStorage وwindow بسيطان — المخزن يعمل في المتصفح فقط */
class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

let events = 0;
beforeEach(() => {
  events = 0;
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: new MemoryStorage(),
    dispatchEvent: () => {
      events++;
      return true;
    },
  };
});
afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

const BOOKING: NewRequest = {
  kind: "booking",
  customer_name: "سعد",
  customer_phone: "0551234567",
  vehicle_id: null,
  vehicle_slug: "toyota-camry",
  vehicle_label: "تويوتا كامري 2020",
  service_key: "battery",
  service_label: "بطارية",
  slot_date: "2026-12-01",
  slot_time: "09:30",
  notes: "",
  details: [],
};

describe("الدخول التجريبي", () => {
  it("يوحّد رقم الجوال ويقبل 05xxxxxxxx فقط", () => {
    expect(normalizePhone("٠٥٥١٢٣٤٥٦٧")).toBe("0551234567");
    expect(normalizePhone("+966 55 123 4567")).toBe("0551234567");
    expect(normalizePhone("551234567")).toBe("0551234567");
    expect(isValidPhone("0551234567")).toBe(true);
    expect(isValidPhone("0451234567")).toBe(false);
    expect(phoneToWhatsApp("0551234567")).toBe("966551234567");
  });

  it(`الكود ${DEMO_CODE} يدخل، وغيره يرفض`, async () => {
    expect(await signIn({ name: "سعد", phone: "0551234567", code: "1234" })).toBeNull();
    expect(readUser()).toBeNull();
    const user = await signIn({ name: " سعد ", phone: "0551234567", code: "٠٠٠٠" });
    expect(user?.name).toBe("سعد");
    expect(readUser()?.phone).toBe("0551234567");
    await signOut();
    expect(readUser()).toBeNull();
  });
});

describe("الطلبات", () => {
  it("createRequest ينشئ طلباً «تحت المراجعة» ويطلق حدث التغيّر", async () => {
    const row = await createRequest(BOOKING);
    expect(row.stage).toBe("requested");
    expect(row.code).toMatch(/^TD-\d{5}$/);
    expect(row.history).toHaveLength(1);
    expect(events).toBeGreaterThan(0);
    expect(await listRequests({ customer_phone: "0551234567" })).toHaveLength(1);
    expect(await listRequests({ customer_phone: "0500000000" })).toHaveLength(0);
  });

  it("المسار كامل: اعتماد بعربون ← كاش ← المراحل ← التسليم، والتواريخ تُسجَّل", async () => {
    const row = await createRequest(BOOKING);
    const approved = await approveRequest(row.id, { date: "2026-12-02", time: "10:00", amount: 20000, payment_type: "deposit" }, "supervisor");
    expect(approved?.stage).toBe("confirmed");
    expect(approved?.approved_at).not.toBeNull();
    const paid = await confirmPayment(row.id, "cash", "supervisor");
    expect(paid?.stage).toBe("paid");
    expect(paid?.paid_at).not.toBeNull();
    for (const stage of ["prep", "install", "ready", "delivered"] as const) await setStage(row.id, stage, "supervisor");
    const [done] = await listRequests();
    expect(done.stage).toBe("delivered");
    expect(done.delivered_at).not.toBeNull();
    expect(done.history.map((h) => h.stage)).toEqual(["requested", "confirmed", "paid", "prep", "install", "ready", "delivered"]);
    expect(requestProgress(done).delivered).toBe(true);
  });

  it("updateRequest على طلب غير موجود يرجع null", async () => {
    expect(await updateRequest("nope", { notes: "x" })).toBeNull();
  });

  it("الإلغاء يكسر المحطة التي وصلها الطلب", async () => {
    const row = await createRequest(BOOKING);
    await approveRequest(row.id, { date: "2026-12-02", time: "10:00", amount: 70000, payment_type: "full" }, "manager");
    const cancelled = await cancelRequest(row.id, "العميل اعتذر", "manager");
    const progress = requestProgress(cancelled!);
    expect(progress.cancelled).toBe(true);
    expect(progress.stages[1].state).toBe("failed");
    expect(progress.stages[0].state).toBe("done");
  });

  it("محطات الطريق: تحت المراجعة عند الطلب، ومعتمد عند التأكيد، وجاهز للاستلام عند التسليم", () => {
    const base = sampleRequests(new Date("2026-11-27T10:00:00"));
    const requested = base.find((r) => r.stage === "requested")!;
    expect(requestProgress(requested).currentIndex).toBe(0);
    expect(requestProgress(requested).stages[0].label).toBe("تحت المراجعة");
    const confirmed = base.find((r) => r.stage === "confirmed")!;
    expect(requestProgress(confirmed).currentIndex).toBe(1);
    expect(requestProgress(confirmed).stages[1].label).toBe("معتمد");
    const ready = { ...requested, stage: "ready" as const };
    expect(requestProgress(ready).currentIndex).toBe(5);
    expect(requestProgress(ready).stages[5].label).toBe("جاهز للاستلام");
  });

  it("طلبات المثال متنوعة، والمبالغ فيها مبلغ المثال الواحد فقط، والتصفير يمسح المخزن", async () => {
    const samples = sampleRequests();
    expect(new Set(samples.map((r) => r.kind)).size).toBe(5);
    expect(new Set(samples.map((r) => r.stage)).size).toBeGreaterThanOrEqual(4);
    expect(samples.every((r) => r.amount === null || r.amount === 70000)).toBe(true);
    // طلبات المفاتيح بكلمة «طقم مفاتيح»، والاستلام برمجة في المركز
    const keys = samples.filter((r) => r.kind === "keys");
    expect(keys).toHaveLength(3);
    expect(keys.every((r) => r.service_label.startsWith("طقم مفاتيح"))).toBe(true);
    expect(keys.every((r) => r.details.some((d) => d.label === "الاستلام" && d.value === "برمجة في المركز"))).toBe(true);
    expect(JSON.stringify(samples)).not.toMatch(/مفتاحين|باقة/);
    await addRequests(samples);
    await signIn({ name: "سعد", phone: "0551234567", code: "0000" });
    await setPrice("tasfiya:accord-2013-2017:agency", 65000);
    expect(await listRequests()).toHaveLength(samples.length);
    await resetDemo();
    expect(await listRequests()).toHaveLength(0);
    expect(readPriceOverrides()).toEqual({});
    expect(readUser()).toBeNull();
  });
});

describe("الأسعار", () => {
  it("السعر المعروض = الأساسي وفوقه تعديل اللوحة، وnull يرجعه للأساسي", async () => {
    const key = "tasfiya:accord-2013-2017:agency";
    expect(resolvePrice(70000, readPriceOverrides(), key)).toBe(70000);
    await setPrice(key, 65000);
    expect(resolvePrice(70000, readPriceOverrides(), key)).toBe(65000);
    await setPrice(key, null);
    expect(resolvePrice(70000, readPriceOverrides(), key)).toBe(70000);
    expect(resolvePrice(null, {}, "tasfiya:x:agency")).toBeNull();
  });
});
