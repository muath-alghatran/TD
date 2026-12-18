/**
 * قرار proxy لكل مسار وسطح (برومت v3.0 §3): سطح اللوحة يعيد كتابة كل صفحة إلى /admin، وسطح الموقع
 * يحجب /admin، والسطحان معاً لا توجيه. وتحديث الجلسة لصفحات الجلسة وحدها.
 */
import { describe, expect, it } from "vitest";
import { NOT_FOUND_REWRITE, adminRoutePath, isStaticFile, needsSession, routeRequest, toAdminPath } from "./routes";

describe("سطح اللوحة (admin)", () => {
  it("الجذر وصفحات العميل تُعاد كتابتها إلى /admin<المسار> بجلسة", () => {
    expect(routeRequest("/", "admin")).toEqual({ type: "rewrite", pathname: "/admin", session: true });
    expect(routeRequest("/orders", "admin")).toEqual({ type: "rewrite", pathname: "/admin/orders", session: true });
    expect(routeRequest("/parts/alternator", "admin")).toEqual({ type: "rewrite", pathname: "/admin/parts/alternator", session: true });
    expect(routeRequest("/login", "admin")).toEqual({ type: "rewrite", pathname: "/admin/login", session: true });
    expect(routeRequest("/orders/", "admin")).toEqual({ type: "rewrite", pathname: "/admin/orders", session: true });
  });

  it("ما تحت /admin يمر كما هو بجلسة، و/administrator ليس من اللوحة", () => {
    expect(routeRequest("/admin", "admin")).toEqual({ type: "next", session: true });
    expect(routeRequest("/admin/login", "admin")).toEqual({ type: "next", session: true });
    expect(routeRequest("/administrator", "admin")).toEqual({ type: "rewrite", pathname: "/admin/administrator", session: true });
  });

  it("_next وapi والملفات الثابتة لا تُمس، وrobots.txt يمنع الفهرسة", () => {
    expect(routeRequest("/_next/static/chunks/a.js", "admin")).toEqual({ type: "next", session: false });
    expect(routeRequest("/_next/data/x.json", "admin")).toEqual({ type: "next", session: false });
    expect(routeRequest("/api/revalidate", "admin")).toEqual({ type: "next", session: false });
    expect(routeRequest("/favicon.ico", "admin")).toEqual({ type: "next", session: false });
    expect(routeRequest("/icon.png", "admin")).toEqual({ type: "next", session: false });
    expect(routeRequest("/.well-known/security.txt", "admin")).toEqual({ type: "next", session: false });
    expect(routeRequest("/robots.txt", "admin")).toEqual({ type: "robots_disallow" });
  });
});

describe("سطح الموقع (site)", () => {
  it("/admin وما تحته 404", () => {
    expect(routeRequest("/admin", "site")).toEqual({ type: "not_found" });
    expect(routeRequest("/admin/login", "site")).toEqual({ type: "not_found" });
    expect(routeRequest("/admin/orders/123", "site")).toEqual({ type: "not_found" });
    expect(NOT_FOUND_REWRITE.startsWith("/_")).toBe(true);
  });

  it("الصفحات الثابتة بلا جلسة، وصفحات الجلسة بجلسة", () => {
    for (const path of ["/", "/parts", "/parts/alternator", "/keys", "/booking", "/about", "/verify/abc", "/administrator"]) {
      expect(routeRequest(path, "site")).toEqual({ type: "next", session: false });
    }
    for (const path of ["/login", "/orders", "/orders/123", "/garage", "/cart", "/checkout"]) {
      expect(routeRequest(path, "site")).toEqual({ type: "next", session: true });
    }
    expect(routeRequest("/robots.txt", "site")).toEqual({ type: "next", session: false });
  });
});

describe("السطحان معاً (both)", () => {
  it("لا توجيه: اللوحة تحت /admin بجلستها، والموقع كما هو", () => {
    expect(routeRequest("/admin", "both")).toEqual({ type: "next", session: true });
    expect(routeRequest("/admin/mfa", "both")).toEqual({ type: "next", session: true });
    expect(routeRequest("/", "both")).toEqual({ type: "next", session: false });
    expect(routeRequest("/orders", "both")).toEqual({ type: "next", session: true });
    expect(routeRequest("/robots.txt", "both")).toEqual({ type: "next", session: false });
  });
});

describe("المساعدات", () => {
  it("الملف الثابت بامتداد في آخر جزء", () => {
    expect(isStaticFile("/opengraph-image.jpg")).toBe(true);
    expect(isStaticFile("/fonts/a.woff2")).toBe(true);
    expect(isStaticFile("/parts/alternator")).toBe(false);
    expect(isStaticFile("/")).toBe(false);
  });

  it("صفحات الجلسة بحدود الأجزاء", () => {
    expect(needsSession("/orders")).toBe(true);
    expect(needsSession("/ordersx")).toBe(false);
    expect(needsSession("/admin/x")).toBe(true);
    expect(needsSession("/parts")).toBe(false);
  });

  it("مسار اللوحة من عنوان المتصفح (usePathname في سطح اللوحة)", () => {
    expect(toAdminPath("/")).toBe("/admin");
    expect(toAdminPath("/admin/orders")).toBe("/admin/orders");
    expect(adminRoutePath("/orders/5")).toBe("/admin/orders/5");
    expect(adminRoutePath("")).toBe("/admin");
  });
});
