import { expect, test } from "@playwright/test";
import { loginStaff } from "./admin-helpers";

/**
 * سطح اللوحة المستقل (docs/brief-v3.0.md §3، APP_SURFACE=admin، نطاق admin.<الدومين>): الجذر يعرض اللوحة،
 * وصفحات العميل 404، وكل الردود noindex، والروابط الداخلية بلا البادئة /admin، والدخول والخروج سليمان، ورأس
 * الموقع وفوتره لا يظهران. يحتاج خادماً ثانياً بهذا السطح على النسخة المبنية نفسها (APP_SURFACE يُقرأ وقت
 * التشغيل): APP_SURFACE=admin npx next start -p 3203 ثم E2E_ADMIN_SURFACE_URL=http://localhost:3203.
 * بدون المتغير يُتخطى الملف. اختبار proxy بالوحدة (src/proxy.test.ts) يغطي القرار نفسه بلا خادم.
 */
const URL_ADMIN = process.env.E2E_ADMIN_SURFACE_URL;
test.skip(!URL_ADMIN, "E2E_ADMIN_SURFACE_URL غير مضبوط: يلزم خادم بـAPP_SURFACE=admin");
test.use({ baseURL: URL_ADMIN, viewport: { width: 1180, height: 820 } });

test("الجذر يفتح الدخول ثم اللوحة، بلا رأس الموقع ولا فوتره، وكل الردود noindex", async ({ page }) => {
  const root = await page.goto("/");
  expect(root?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(page).toHaveURL(/\/admin\/login\?next=/);
  await expect(page.getByRole("link", { name: "متجر المفاتيح" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "سياسة الشحن" })).toHaveCount(0);

  await loginStaff(page, "supervisor");
  await expect(page.getByRole("link", { name: "متجر المفاتيح" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "سياسة الشحن" })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);

  // الروابط الداخلية بلا البادئة، والتنقل يعمل
  const hrefs = await page.getByRole("navigation", { name: "أقسام لوحة التحكم" }).getByRole("link").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  expect(hrefs.length).toBeGreaterThanOrEqual(8);
  for (const href of hrefs) expect(href, "رابط قسم").not.toMatch(/^\/admin(\/|$)/);
  expect(hrefs).toContain("/orders");
  await page.getByRole("navigation", { name: "أقسام لوحة التحكم" }).getByRole("link", { name: "الطلبات" }).click();
  await page.waitForURL((url) => url.pathname === "/orders");
  await expect(page.locator("main#main h1")).toContainText("الطلبات");
  // رابط من داخل الصفحة (عرض مرشح) بلا بادئة أيضاً
  const inner = await page.locator("main a[href]").evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
  for (const href of inner.filter((h) => h.startsWith("/"))) expect(href).not.toMatch(/^\/admin(\/|$)/);
});

test("صفحات العميل 404 بـnoindex، وrobots.txt يمنع كل شيء، وخريطة الموقع 404", async ({ page, request }) => {
  for (const path of ["/parts", "/parts/alternator", "/keys", "/cart", "/shipping-policy"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
    expect(res?.headers()["x-robots-tag"], path).toContain("noindex");
  }
  // 404 اللوحة لا 404 الموقع: بلا شريط الموقع ولا روابطه، وزرها يرجع للوحة
  await expect(page.getByRole("heading", { level: 1, name: "هذه الصفحة غير موجودة" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ارجع للوحة التحكم" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "الرجوع إلى الرئيسية" })).toHaveCount(0);
  const links = await page.locator("a[href]").evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
  for (const href of links) expect(href, "رابط في 404 اللوحة").not.toMatch(/^\/(parts|keys|booking|packages|cart|orders|garage|tow|support|about)(\/|$)/);
  const robots = await request.get("/robots.txt");
  expect(await robots.text()).toContain("Disallow: /");
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(404);
  expect(await sitemap.text()).not.toContain("href=\"/parts\"");
});

test("الخروج يرجع لصفحة الدخول، وصفحة محمية بلا دخول تعيد التوجيه للدخول ثم ترجع لها", async ({ page }) => {
  await page.goto("/orders");
  await expect(page).toHaveURL(/\/admin\/login\?next=/);
  await page.getByLabel("اسم المستخدم").fill("supervisor");
  await page.getByLabel("كلمة المرور").fill("local-test-supervisor");
  await page.getByRole("button", { name: /دخول اللوحة/ }).click();
  await page.waitForURL((url) => /\/(admin\/)?orders$/.test(url.pathname));
  await expect(page.locator("main#main h1")).toContainText("الطلبات");

  await page.getByLabel(/^حسابك:/).click();
  await page.getByRole("button", { name: "خروج" }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.goto("/orders");
  await expect(page).toHaveURL(/\/admin\/login\?next=/);
});
