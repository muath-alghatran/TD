/**
 * قرار proxy لكل مسار وسطح (برومت v3.0 §3): سطح اللوحة يعيد كتابة كل صفحة إلى /admin، وسطح الموقع
 * يحجب /admin، والسطحان معاً لا توجيه. وتحديث الجلسة لصفحات الجلسة وحدها.
 */
import { describe, expect, it } from "vitest";
import { NOT_FOUND_REWRITE, adminRoutePath, isPublicMediaPath, isStaticFile, needsSession, routeRequest, toAdminPath } from "./routes";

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
    expect(routeRequest("/brand/td-shield.png", "admin")).toEqual({ type: "next", session: false });
    expect(routeRequest("/_vercel/insights/script.js", "admin")).toEqual({ type: "next", session: false });
    expect(routeRequest("/robots.txt", "admin")).toEqual({ type: "robots_disallow" });
  });

  it("صورة الكتالوج العامة تُخدم كما هي (مصغّرة حقل الصورة)، وما تحتها ليس صورة", () => {
    expect(routeRequest("/media/0b0e7c0e-1111-4222-8333-444455556666", "admin")).toEqual({ type: "next", session: false });
    expect(routeRequest("/media", "admin")).toEqual({ type: "rewrite", pathname: "/admin/media", session: true });
    expect(routeRequest("/media/a/b", "admin")).toEqual({ type: "rewrite", pathname: "/admin/media/a/b", session: true });
  });

  it("مسار فيه نقطة ليس ملفاً ثابتاً: يُعاد كتابته كغيره", () => {
    expect(routeRequest("/orders/TD-00001.x", "admin")).toEqual({ type: "rewrite", pathname: "/admin/orders/TD-00001.x", session: true });
    expect(routeRequest("/admin/orders/TD-00001.x", "admin")).toEqual({ type: "next", session: true });
  });
});

describe("سطح الموقع (site)", () => {
  it("/admin وما تحته 404", () => {
    expect(routeRequest("/admin", "site")).toEqual({ type: "not_found" });
    expect(routeRequest("/admin/login", "site")).toEqual({ type: "not_found" });
    expect(routeRequest("/admin/orders/123", "site")).toEqual({ type: "not_found" });
    expect(NOT_FOUND_REWRITE.startsWith("/_")).toBe(true);
  });

  it("مسار لوحة فيه نقطة 404 أيضاً: الامتداد لا يفتح صفحات اللوحة على رابط الموقع", () => {
    for (const path of ["/admin/orders/TD-00001.x", "/admin/customers/x.y", "/admin/catalog/part_types/a.b", "/admin/login.x", "/admin/users/1.png"]) {
      expect(routeRequest(path, "site"), path).toEqual({ type: "not_found" });
    }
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
  it("الملف الثابت: امتداد في آخر جزء، في جذر الموقع أو تحت مجلد من public", () => {
    for (const path of ["/opengraph-image.jpg", "/favicon.ico", "/manifest.webmanifest", "/brand/td-shield.png", "/icons/td-icon-192.png", "/media/center-facade.jpg", "/samples/a.pdf", "/.well-known/security.txt"]) {
      expect(isStaticFile(path), path).toBe(true);
    }
    for (const path of ["/parts/alternator", "/", "/admin/orders/TD-1.x", "/orders/a.b", "/fonts/a.woff2", "/brand", "/media/0b0e7c0e-1111-4222-8333-444455556666"]) {
      expect(isStaticFile(path), path).toBe(false);
    }
  });

  it("صورة الكتالوج العامة: جزء واحد بلا امتداد تحت /media", () => {
    expect(isPublicMediaPath("/media/0b0e7c0e-1111-4222-8333-444455556666")).toBe(true);
    expect(isPublicMediaPath("/media/center-facade.jpg")).toBe(false);
    expect(isPublicMediaPath("/media")).toBe(false);
    expect(isPublicMediaPath("/media/a/b")).toBe(false);
    expect(isPublicMediaPath("/admin/media/x")).toBe(false);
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
