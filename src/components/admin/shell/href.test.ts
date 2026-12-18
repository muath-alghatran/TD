import { describe, expect, it } from "vitest";
import { adminBaseFor, adminHrefFor, joinAdminHref, stripAdminBase } from "./href";
import { navPrefCookie, parseNavPref } from "./nav-pref";

describe("adminHref: مسار موحد للسطحين", () => {
  it("سطح الموقع ومحلياً: بالبادئة /admin", () => {
    expect(adminHrefFor("/orders", "site")).toBe("/admin/orders");
    expect(adminHrefFor("/orders", "both")).toBe("/admin/orders");
    expect(adminHrefFor("/", "site")).toBe("/admin");
    expect(adminHrefFor("", "both")).toBe("/admin");
  });

  it("سطح اللوحة: المسار وحده (proxy يعيد كتابته إلى /admin…)", () => {
    expect(adminHrefFor("/orders", "admin")).toBe("/orders");
    expect(adminHrefFor("/", "admin")).toBe("/");
    expect(adminHrefFor("", "admin")).toBe("/");
  });

  it("الاستعلام والعلامة يبقيان، والمسار بلا «/» يُكمل", () => {
    expect(adminHrefFor("/orders?view=new#top", "site")).toBe("/admin/orders?view=new#top");
    expect(adminHrefFor("?q=1", "site")).toBe("/admin?q=1");
    expect(adminHrefFor("/?q=1", "admin")).toBe("/?q=1");
    expect(adminHrefFor("orders/7", "admin")).toBe("/orders/7");
  });

  it("المسار المبدوء بالبادئة لا تتكرر بادئته، والروابط الخارجية كما هي", () => {
    expect(joinAdminHref("/admin", "/admin/orders")).toBe("/admin/orders");
    expect(joinAdminHref("", "/admin/orders")).toBe("/orders");
    expect(joinAdminHref("/admin", "https://wa.me/966500000000")).toBe("https://wa.me/966500000000");
    expect(joinAdminHref("/admin", "mailto:x@y.z")).toBe("mailto:x@y.z");
  });

  it("البادئة من السطح", () => {
    expect(adminBaseFor("admin")).toBe("");
    expect(adminBaseFor("site")).toBe("/admin");
    expect(adminBaseFor("both")).toBe("/admin");
  });
});

describe("stripAdminBase: usePathname يقرأ عنوان المتصفح", () => {
  it("العنوانان لنفس الصفحة يرجعان مساراً واحداً", () => {
    expect(stripAdminBase("/admin/orders/1")).toBe("/orders/1");
    expect(stripAdminBase("/orders/1")).toBe("/orders/1");
    expect(stripAdminBase("/admin")).toBe("/");
    expect(stripAdminBase("/admin/")).toBe("/");
    expect(stripAdminBase("")).toBe("/");
  });

  it("ما ليس تحت /admin يبقى كما هو", () => {
    expect(stripAdminBase("/administrator")).toBe("/administrator");
  });
});

describe("حالة القائمة الجانبية في كوكي", () => {
  it("القيم المعروفة فقط، والباقي auto", () => {
    expect(parseNavPref("collapsed")).toBe("collapsed");
    expect(parseNavPref("expanded")).toBe("expanded");
    expect(parseNavPref(undefined)).toBe("auto");
    expect(parseNavPref("x")).toBe("auto");
  });

  it("الكوكي للمسار كله وسنة", () => {
    expect(navPrefCookie("collapsed")).toBe("td_adm_nav=collapsed; path=/; max-age=31536000; samesite=lax");
  });
});
