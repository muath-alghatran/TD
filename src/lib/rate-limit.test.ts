/**
 * حد المحاولات: الموضوع والنطاق لكل نموذج، والتخطي للعنوان المحلي وأرقام الاختبار وحدهما، والرفض عند
 * تعذّر القاعدة، والعدّ الحقيقي في القاعدة المحلية (check_rate_limit: 5 أكواد في الساعة لكل جوال).
 */
import { afterAll, describe, expect, it } from "vitest";
import { bootLocalDb, type LocalDb } from "@/lib/db/local/instance";
import { createLocalExecutor } from "@/lib/db/exec/local";
import type { Executor } from "@/lib/db/exec/types";
import { allowOtpSend, allowOtpVerify, allowPublicForm, allowStaffLogin, clientIp, dbRateLimiter, isLocalIp, type RateLimiter, type RateScope } from "./rate-limit";

function recorder(allowed = true): RateLimiter & { calls: [RateScope, string][] } {
  const calls: [RateScope, string][] = [];
  return {
    calls,
    async allow(scope, subject) {
      calls.push([scope, subject]);
      return allowed;
    },
  };
}

describe("الموضوع والتخطي", () => {
  it("العنوان من x-real-ip ثم أول x-forwarded-for", () => {
    expect(clientIp(new Headers({ "x-real-ip": "203.0.113.9", "x-forwarded-for": "198.51.100.1" }))).toBe("203.0.113.9");
    expect(clientIp(new Headers({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" }))).toBe("198.51.100.1");
    expect(clientIp(new Headers())).toBeNull();
  });

  it("المحلي: غير المعروف والجهاز نفسه فقط", () => {
    expect(isLocalIp(null)).toBe(true);
    expect(isLocalIp("::1")).toBe(true);
    expect(isLocalIp("::ffff:127.0.0.1")).toBe(true);
    expect(isLocalIp("203.0.113.9")).toBe(false);
    expect(isLocalIp("10.1.2.3")).toBe(false);
  });

  it("طلب الكود: بالجوال وبالعنوان، ورقم الاختبار لا يُعدّ بالجوال", async () => {
    const r = recorder();
    expect(await allowOtpSend(r, { phone: "0551234567", ip: "203.0.113.9" })).toBe(true);
    expect(r.calls).toEqual([
      ["otp_phone", "0551234567"],
      ["otp_ip", "send:203.0.113.9"],
    ]);
    const t = recorder();
    await allowOtpSend(t, { phone: "0500000001", ip: "::1", testNumber: true });
    expect(t.calls).toEqual([]);
  });

  it("محاولة الكود: 10 كل 10 دقائق لكل جوال، وبالعنوان", async () => {
    const r = recorder();
    await allowOtpVerify(r, { phone: "0551234567", ip: "203.0.113.9" });
    expect(r.calls).toEqual([
      ["public_form", "otp_verify:0551234567"],
      ["otp_ip", "verify:203.0.113.9"],
    ]);
    expect(await allowOtpVerify(recorder(false), { phone: "0551234567", ip: null })).toBe(false);
  });

  it("دخول الموظفين والنماذج العامة بالعنوان، والمحلي بلا عدّ", async () => {
    const r = recorder(false);
    expect(await allowStaffLogin(r, "203.0.113.9")).toBe(false);
    expect(await allowStaffLogin(r, "127.0.0.1")).toBe(true);
    expect(await allowPublicForm(r, "return", "203.0.113.9")).toBe(false);
    expect(r.calls).toEqual([
      ["staff_login", "ip:203.0.113.9"],
      ["public_form", "return:203.0.113.9"],
    ]);
  });

  it("تعذّر القاعدة = رفض (لا عدّ = لا مرور)", async () => {
    const broken = { rpc: async () => Promise.reject(new Error("down")) } as unknown as Executor;
    const spy = console.error;
    console.error = () => {};
    try {
      expect(await dbRateLimiter(broken).allow("otp_phone", "0551234567")).toBe(false);
    } finally {
      console.error = spy;
    }
  });
});

describe("العدّ في القاعدة المحلية", () => {
  let db: LocalDb | null = null;
  afterAll(async () => {
    await db?.close();
  });

  it("5 أكواد في الساعة لكل جوال، والسادس يُرفض، وجوال آخر مستقل", async () => {
    db = await bootLocalDb({ fixtures: false });
    // العدّاد للخادم وحده: جلسة الزائر لا تنفّذ check_rate_limit
    const limiter = dbRateLimiter(createLocalExecutor({ role: "service_role" }, { db }));
    const results: boolean[] = [];
    for (let i = 0; i < 6; i++) results.push(await allowOtpSend(limiter, { phone: "0551234567", ip: null }));
    expect(results).toEqual([true, true, true, true, true, false]);
    expect(await allowOtpSend(limiter, { phone: "0551234568", ip: null })).toBe(true);
    // 20 في الساعة لكل عنوان
    const byIp: boolean[] = [];
    for (let i = 0; i < 21; i++) byIp.push(await limiter.allow("otp_ip", "send:203.0.113.50"));
    expect(byIp.filter(Boolean)).toHaveLength(20);
    expect(byIp[20]).toBe(false);
  }, 60_000);
});
