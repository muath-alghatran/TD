import { expect, test } from "@playwright/test";

/* جودة الموقع (docs/brief-v2.1.md §8): ترويسات الأمان، وrobots والرابط الأساسي، وأيقونة الموقع، وعدد الخطوط المحمَّلة مسبقاً */

const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "content-security-policy": "frame-ancestors 'none'",
  "permissions-policy": "camera=(), microphone=(), geolocation=(self)",
};

/** الصفحات المفهرسة ورابطها الأساسي */
const INDEXED = ["/", "/parts", "/parts/alternator", "/about", "/keys", "/booking", "/symptoms", "/tow", "/support", "/privacy", "/returns", "/warranty"];
/** ما لا يُفهرس: خاص بمتصفح العميل أو أداة داخلية */
const PRIVATE = ["/admin", "/orders", "/garage", "/cart", "/checkout", "/login", "/verify", "/styleguide", "/progress"];

test("ترويسات الأمان على الصفحات الثابتة والمتغيرة والملفات", async ({ request }) => {
  for (const path of ["/", "/parts", "/booking", "/orders", "/robots.txt", "/brand/td-shield.png"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const headers = response.headers();
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(headers[name], `${path}: ${name}`).toBe(value);
  }
});

/**
 * صفحات العميل الثابتة تبقى ثابتة: قراءة وقت الطلب (cookies أو connection) في ملف يدخل شجرة كل صفحة، مثل
 * 404 الجذر، تجعلها كلها ديناميكية بلا خطأ بناء، فيسقط التخزين ويزيد زمن أول بايت. الصفحة الديناميكية ترجع
 * no-store، والثابتة لا. (/booking و/login و/orders ديناميكية بطبعها: تقرأ الرابط أو الجلسة.)
 */
test("صفحات العميل الثابتة لا ترجع no-store", async ({ request }) => {
  for (const path of ["/", "/parts", "/parts/alternator", "/keys", "/about", "/tow", "/cart", "/checkout", "/support", "/shipping-policy"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const cache = response.headers()["cache-control"] ?? "";
    expect(cache, `${path}: ${cache}`).not.toMatch(/no-store|private/);
  }
  const dynamic = await request.get("/orders");
  expect(dynamic.headers()["cache-control"] ?? "").toMatch(/no-store|private/);
});

test("robots.txt يسمح بالفهرسة ويمنع الخاص ويشير لخريطة الموقع", async ({ request }) => {
  const body = await (await request.get("/robots.txt")).text();
  expect(body).toMatch(/^User-Agent: \*$/im);
  expect(body).toMatch(/^Allow: \/$/m);
  for (const path of PRIVATE) expect(body, path).toMatch(new RegExp(`^Disallow: ${path}$`, "m"));
  expect(body).toMatch(/^Sitemap: https:\/\/.+\/sitemap\.xml$/m);
  // والصفحات المفهرسة غير ممنوعة
  for (const path of INDEXED.slice(1)) expect(body, path).not.toMatch(new RegExp(`^Disallow: ${path}$`, "m"));

  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/parts", "/keys", "/booking", "/parts/alternator"]) expect(sitemap, path).toContain(`${path}</loc>`);
  for (const path of PRIVATE) expect(sitemap, path).not.toContain(`${path}</loc>`);
});

test("الرابط الأساسي في كل صفحة مفهرسة ومنها الرئيسية، والخاصة لا تُفهرس", async ({ page }) => {
  for (const path of INDEXED) {
    await page.goto(path);
    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical, path).toHaveCount(1);
    const href = new URL((await canonical.getAttribute("href")) ?? "");
    expect(href.pathname, path).toBe(path);
    expect(href.search, path).toBe("");
    await expect(page.locator('meta[name="robots"][content*="noindex"]'), path).toHaveCount(0);
  }

  // صفحة عرض تصفية: رابطها الأساسي مسارها
  await page.goto("/");
  const offer = await page.locator('a[href^="/packages/"]').first().getAttribute("href");
  expect(offer).toBeTruthy();
  await page.goto(offer as string);
  expect(new URL((await page.locator('link[rel="canonical"]').getAttribute("href")) ?? "").pathname).toBe(offer);

  for (const path of ["/orders", "/garage", "/login", "/admin/login", "/styleguide", "/styleguide/viewport"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute("content", /noindex/);
  }
});

test("أيقونة الموقع صغيرة، ومقاس 512 في manifest فقط", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="icon"]').first().getAttribute("href");
  expect(href).toBeTruthy();
  const icon = await request.get(href as string);
  expect(icon.status()).toBe(200);
  expect((await icon.body()).byteLength).toBeLessThanOrEqual(10 * 1024);

  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = (await (await request.get(manifestHref as string)).json()) as { icons: { src: string; sizes: string }[] };
  expect(manifest.icons.map((i) => i.sizes)).toContain("512x512");
  const big = manifest.icons.find((i) => i.sizes === "512x512");
  expect((await request.get(big?.src as string)).status()).toBe(200);
});

test("ملفات الخط المحمَّلة مسبقاً لا تزيد عن ثمانية في أي صفحة مفهرسة", async ({ request }) => {
  for (const path of INDEXED) {
    const response = await request.get(path);
    // الصفحة الثابتة تكتبها وسوماً في HTML، والمتغيرة (مثل الحجز) ترسلها في ترويسة Link
    const tags = ((await response.text()).match(/<link[^>]+rel="preload"[^>]*>/g) ?? []).filter((tag) => tag.includes('as="font"'));
    const header = (response.headers()["link"] ?? "").split(",").filter((part) => part.includes('as="font"'));
    const fonts = new Set([...tags.map((tag) => /href="([^"]+)"/.exec(tag)?.[1]), ...header.map((part) => /<([^>]+)>/.exec(part)?.[1])]);
    expect(fonts.size, path).toBeGreaterThan(0);
    expect(fonts.size, path).toBeLessThanOrEqual(8);
  }
});

test("التحميل المسبق يبدأ بخط النص العربي ثم لاتيني النص، والعناوين وأرقامها آخراً", async ({ request }) => {
  // الترتيب هو ترتيب الجلب (القرار 374): خط النص الذي يصل بعد أول رسم يعيد التفاف السطور فتقفز الصفحة.
  // Next يرتّب الوسوم أبجدياً على اسم الملف، فالأسماء في src/app/fonts مرقّمة بأولويتها
  const html = await (await request.get("/tow")).text();
  const order = (html.match(/<link[^>]+rel="preload"[^>]*>/g) ?? [])
    .filter((tag) => tag.includes('as="font"'))
    .map((tag) => /href="[^"]*\/([^"/]+?)\.p\.[^"]*"/.exec(tag)?.[1] ?? tag);
  expect(order).toEqual([
    "1_ibm_plex_sans_arabic_arabic_400_normal",
    "2_ibm_plex_sans_arabic_arabic_600_normal",
    "3_barlow_latin_400_normal",
    "4_barlow_latin_600_normal",
    "5_ibm_plex_sans_arabic_arabic_500_normal",
    "6_readex_pro_arabic_wght_normal",
    "7_barlow_condensed_latin_600_normal",
    "8_barlow_condensed_latin_700_normal",
  ]);
});
