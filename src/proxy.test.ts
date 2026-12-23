/**
 * proxy على الطلب نفسه (NextRequest) بسطوح مختلفة: إعادة الكتابة والحجب وrobots، وترويسة المسار لصفحات
 * الجلسة، وتحديث جلسة Supabase لصفحات الجلسة وحدها، وأن matcher لا يشغّل proxy على الملفات الثابتة.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getRewrittenUrl, isRewrite, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PUBLIC_DIRS, isStaticFile } from "@/lib/db/auth/routes";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db/auth/proxy-session", () => ({ refreshSupabaseSession: refresh }));

import { config, proxy } from "./proxy";

const BASE = "https://td.test";

function request(path: string): NextRequest {
  return new NextRequest(new URL(path, BASE));
}

/** ترويسة طلب مرّرها proxy للصفحة (NextResponse.next({ request: { headers } })) */
function forwarded(response: NextResponse, name: string): string | null {
  return response.headers.get(`x-middleware-request-${name}`);
}

beforeEach(() => {
  refresh.mockReset();
  refresh.mockImplementation(async (_req: NextRequest, headers: Headers, make: (h: Headers) => NextResponse) => {
    const res = make(headers);
    res.headers.set("x-test-refreshed", "1");
    return res;
  });
  vi.stubEnv("DB_DRIVER", "local");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("سطح اللوحة", () => {
  beforeEach(() => vi.stubEnv("APP_SURFACE", "admin"));

  it("الجذر يعرض اللوحة، وصفحة بمسارها واستعلامها، وnoindex", async () => {
    const root = await proxy(request("/"));
    expect(isRewrite(root)).toBe(true);
    expect(getRewrittenUrl(root)).toBe(`${BASE}/admin`);
    expect(root.headers.get("x-robots-tag")).toBe("noindex, nofollow");

    const orders = await proxy(request("/orders?stage=new"));
    expect(getRewrittenUrl(orders)).toBe(`${BASE}/admin/orders?stage=new`);
    expect(forwarded(orders, "x-td-path")).toBe("/orders?stage=new");
  });

  it("صفحات العميل لا تُخدم: كل مسار ليس للوحة يُعاد كتابته تحت /admin (حيث لا صفحة له فـ404) وبـnoindex", async () => {
    for (const path of ["/parts", "/parts/alternator", "/keys", "/booking", "/cart", "/checkout", "/shipping-policy", "/verify/abc", "/invoice/abc", "/review/abc"]) {
      const res = await proxy(request(path));
      expect(isRewrite(res), path).toBe(true);
      expect(getRewrittenUrl(res), path).toBe(`${BASE}/admin${path}`);
      expect(res.headers.get("x-robots-tag"), path).toBe("noindex, nofollow");
    }
  });

  it("ما تحت /admin يمر بلا إعادة كتابة، وrobots.txt يمنع كل شيء", async () => {
    const login = await proxy(request("/admin/login"));
    expect(isRewrite(login)).toBe(false);
    expect(login.headers.get("x-robots-tag")).toBe("noindex, nofollow");

    const robots = await proxy(request("/robots.txt"));
    expect(await robots.text()).toBe("User-agent: *\nDisallow: /\n");
    // خريطة الموقع لا تُعرض على نطاق اللوحة
    expect(getRewrittenUrl(await proxy(request("/sitemap.xml")))).toBe(`${BASE}/admin/_td/not-found`);
  });

  it("صورة الكتالوج العامة تمر كما هي بلا جلسة (مصغّرة حقل الصورة في اللوحة)", async () => {
    const res = await proxy(request("/media/0b0e7c0e-1111-4222-8333-444455556666"));
    expect(isRewrite(res)).toBe(false);
    expect(forwarded(res, "x-td-path")).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("سطح الموقع", () => {
  beforeEach(() => vi.stubEnv("APP_SURFACE", "site"));

  it("/admin وما تحته 404 (صفحة «غير موجودة» للتطبيق)", async () => {
    for (const path of ["/admin", "/admin/login", "/admin/orders/1"]) {
      const res = await proxy(request(path));
      expect(isRewrite(res)).toBe(true);
      expect(getRewrittenUrl(res)).toBe(`${BASE}/_td/not-found`);
    }
  });

  it("كل مسار تحت /admin ← 404 بـnoindex، وصفحات العميل لا تتأثر ولا تحمل noindex", async () => {
    for (const path of ["/admin/orders", "/admin/shipping/new", "/admin/prices/parts/alternator", "/admin/settings?tab=tax", "/admin/orders/TD-00001.x", "/admin/customers/x.y"]) {
      const res = await proxy(request(path));
      expect(getRewrittenUrl(res), path).toBe(`${BASE}/_td/not-found`);
      expect(res.headers.get("x-robots-tag"), path).toBe("noindex, nofollow");
    }
    const home = await proxy(request("/"));
    expect(isRewrite(home)).toBe(false);
    expect(home.headers.get("x-robots-tag")).toBeNull();
  });

  it("الصفحة الثابتة تمر بلا ترويسة مسار، وصفحة الجلسة بترويستها", async () => {
    const parts = await proxy(request("/parts/alternator"));
    expect(isRewrite(parts)).toBe(false);
    expect(forwarded(parts, "x-td-path")).toBeNull();
    expect(parts.headers.get("x-robots-tag")).toBeNull();

    const orders = await proxy(request("/orders/abc"));
    expect(forwarded(orders, "x-td-path")).toBe("/orders/abc");
  });
});

describe("السطحان معاً", () => {
  it("لا توجيه للوحة ولا للموقع", async () => {
    vi.stubEnv("APP_SURFACE", "both");
    expect(isRewrite(await proxy(request("/admin")))).toBe(false);
    expect(isRewrite(await proxy(request("/")))).toBe(false);
  });

  it("بلا متغير خارج Vercel: السطحان معاً", async () => {
    vi.stubEnv("APP_SURFACE", "");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("VERCEL_ENV", "");
    expect(isRewrite(await proxy(request("/admin/mfa")))).toBe(false);
  });
});

describe("تحديث جلسة Supabase", () => {
  it("لصفحات الجلسة وحدها، وحين المشغّل supabase فقط", async () => {
    vi.stubEnv("APP_SURFACE", "site");
    vi.stubEnv("DB_DRIVER", "supabase");
    const orders = await proxy(request("/orders"));
    expect(orders.headers.get("x-test-refreshed")).toBe("1");
    const home = await proxy(request("/"));
    expect(home.headers.get("x-test-refreshed")).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);

    vi.stubEnv("APP_SURFACE", "admin");
    const admin = await proxy(request("/"));
    expect(admin.headers.get("x-test-refreshed")).toBe("1");
    expect(getRewrittenUrl(admin)).toBe(`${BASE}/admin`);

    vi.stubEnv("DB_DRIVER", "local");
    await proxy(request("/admin"));
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});

describe("matcher", () => {
  it("يشغّل proxy على الصفحات وrobots.txt، لا على ملفات Next والصور والملفات الثابتة وAPI", () => {
    const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });
    for (const url of ["/", "/admin", "/admin/login", "/orders/1", "/parts/alternator", "/robots.txt", "/sitemap.xml"]) {
      expect(matches(url), url).toBe(true);
    }
    for (const url of ["/_next/static/chunks/main.js", "/_next/image?url=x", "/favicon.ico", "/icon.png", "/opengraph-image.jpg", "/api/revalidate"]) {
      expect(matches(url), url).toBe(false);
    }
  });

  it("الملف الثابت ملف في الجذر أو تحت مجلد من public، والمسار الذي فيه نقطة في غيرهما صفحة تمر على proxy", () => {
    const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });
    for (const url of ["/admin/orders/TD-00001.x", "/admin/customers/x.y", "/admin/login.x", "/orders/a.b", "/parts/alternator.json", "/media/0b0e7c0e-1111-4222-8333-444455556666", "/brand", "/fonts/a.woff2"]) {
      expect(matches(url), url).toBe(true);
    }
    for (const url of ["/manifest.webmanifest", "/_vercel/insights/script.js", "/_vercel/speed-insights/vitals", "/.well-known/security.txt"]) {
      expect(matches(url), url).toBe(false);
    }
    // مجلدات public في المطابق هي نفسها PUBLIC_DIRS، وهي مجلدات public الفعلية
    for (const dir of PUBLIC_DIRS) {
      expect(matches(`/${dir}/file.png`), dir).toBe(false);
      expect(isStaticFile(`/${dir}/file.png`), dir).toBe(true);
    }
    const onDisk = readdirSync(join(process.cwd(), "public"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    expect([...PUBLIC_DIRS].filter((d) => d !== ".well-known").sort()).toEqual(onDisk.sort());
  });
});
