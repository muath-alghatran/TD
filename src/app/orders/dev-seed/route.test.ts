import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getSession = vi.fn();
const seedOrder = vi.fn(async () => ({ id: "11111111-1111-4111-8111-111111111111", code: "TD-1", stage: "requested" }));
const deliverShipped = vi.fn(async () => undefined);

vi.mock("@/lib/db/session", () => ({ getSession }));
vi.mock("@/lib/db/orders/dev-seed", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/db/orders/dev-seed")>()),
  seedOrder,
  deliverShipped,
}));

const { POST } = await import("./route");

const TEST_PHONE = "0500000001";
const customer = (phone: string) => ({ kind: "customer", customer: { id: "c1", phone, name: "اختبار" } });
const post = (body: unknown = { scenario: "requested_pickup" }) =>
  POST(new Request("http://localhost/orders/dev-seed", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.stubEnv("DB_DRIVER", "local");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("VERCEL_ENV", "");
  getSession.mockReset();
  seedOrder.mockClear();
  deliverShipped.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("/orders/dev-seed", () => {
  it("التنفيذ المحلي خارج Vercel برقم اختبار: يبذر، وبلا فهرسة", async () => {
    getSession.mockResolvedValue(customer(TEST_PHONE));
    const res = await post();
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(seedOrder).toHaveBeenCalledTimes(1);
  });

  it("على Supabase: 404 ولا بذر", async () => {
    vi.stubEnv("DB_DRIVER", "supabase");
    getSession.mockResolvedValue(customer(TEST_PHONE));
    const res = await post();
    expect(res.status).toBe(404);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(seedOrder).not.toHaveBeenCalled();
  });

  it("على Vercel (أي بيئة، حتى مع القاعدة المحلية): 404", async () => {
    getSession.mockResolvedValue(customer(TEST_PHONE));
    for (const env of [{ VERCEL: "1" }, { VERCEL_ENV: "production" }, { VERCEL_ENV: "preview" }, { VERCEL_ENV: "development" }]) {
      vi.unstubAllEnvs();
      vi.stubEnv("DB_DRIVER", "local");
      for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
      expect((await post()).status).toBe(404);
    }
    expect(seedOrder).not.toHaveBeenCalled();
  });

  it("لأي رقم غير أرقام الاختبار: 404", async () => {
    for (const phone of ["0551234567", "0500000000", "", "0500000001 "]) {
      getSession.mockResolvedValue(customer(phone));
      expect((await post()).status).toBe(404);
    }
    expect(seedOrder).not.toHaveBeenCalled();
  });

  it("بلا جلسة عميل (زائر أو موظف): 404، ومثله طلب التسليم", async () => {
    for (const session of [{ kind: "guest" }, { kind: "staff", staff: { id: "s1" } }, { kind: "customer", customer: { id: "c1", phone: null } }]) {
      getSession.mockResolvedValue(session);
      expect((await post()).status).toBe(404);
      expect((await post({ scenario: "deliver", request: "11111111-1111-4111-8111-111111111111" })).status).toBe(404);
    }
    expect(seedOrder).not.toHaveBeenCalled();
    expect(deliverShipped).not.toHaveBeenCalled();
  });

  it("جسم غير صالح 400 بعد التحقق من الجلسة", async () => {
    getSession.mockResolvedValue(customer(TEST_PHONE));
    expect((await post({ scenario: "nope" })).status).toBe(400);
  });
});
