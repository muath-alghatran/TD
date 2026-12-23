/**
 * تجديد جلسة Supabase في proxy: بلا كوكي دخول لا نداء شبكة، ومع التجديد تُكتب الكوكيز على الاستجابة
 * (Set-Cookie وترويسات منع التخزين) وعلى ترويسة الطلب الممرَّرة للصفحة.
 */
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ssr = vi.hoisted(() => ({ setAll: null as null | ((list: { name: string; value: string; options: object }[], headers: Record<string, string>) => void), getClaims: vi.fn() }));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: { cookies: { setAll: typeof ssr.setAll } }) => {
    ssr.setAll = options.cookies.setAll;
    return { auth: { getClaims: ssr.getClaims } };
  },
}));

import { refreshSupabaseSession } from "./proxy-session";

const make = (headers: Headers) => NextResponse.next({ request: { headers } });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  ssr.getClaims.mockReset();
  ssr.setAll = null;
});

afterEach(() => vi.unstubAllEnvs());

describe("refreshSupabaseSession", () => {
  it("بلا كوكي دخول: الاستجابة كما هي بلا عميل ولا نداء", async () => {
    const req = new NextRequest("https://td.test/orders");
    const res = await refreshSupabaseSession(req, new Headers(req.headers), make);
    expect(ssr.getClaims).not.toHaveBeenCalled();
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("الرمز المنتهي يتجدد: Set-Cookie وترويسات منع التخزين، وترويسة الطلب للصفحة بالرمز الجديد", async () => {
    ssr.getClaims.mockImplementation(async () => {
      ssr.setAll?.([{ name: "sb-project-auth-token", value: "new-token", options: { path: "/", sameSite: "lax" } }], {
        "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
      });
      return { data: { claims: { sub: "x" } }, error: null };
    });
    const req = new NextRequest("https://td.test/admin", { headers: { cookie: "sb-project-auth-token=old-token; other=1" } });
    const res = await refreshSupabaseSession(req, new Headers(req.headers), make);
    expect(ssr.getClaims).toHaveBeenCalledTimes(1);
    expect(res.headers.get("set-cookie")).toContain("sb-project-auth-token=new-token");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("x-middleware-request-cookie")).toContain("sb-project-auth-token=new-token");
    expect(res.headers.get("x-middleware-request-cookie")).toContain("other=1");
  });

  it("خطأ في التجديد لا يوقف الصفحة", async () => {
    ssr.getClaims.mockRejectedValue(new Error("network"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const req = new NextRequest("https://td.test/admin", { headers: { cookie: "sb-project-auth-token=old" } });
    const res = await refreshSupabaseSession(req, new Headers(req.headers), make);
    expect(res.status).toBe(200);
    spy.mockRestore();
  });
});
