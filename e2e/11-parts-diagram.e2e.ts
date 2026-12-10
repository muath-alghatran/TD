import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";

/**
 * مخطط السيارة في صفحة القطع (برومت v2.0، القسم 5): الرسم بهيكل سيارة العميل، والنقطة المفتوحة في
 * الرابط (#dg-z7) فيرجع لها العميل من صفحة القطعة. تفاصيل المخطط نفسه في 15-vehicle-diagram.
 * من v2.1 (القسم 7) المخطط أعلى الصفحة بعد البحث، ونسخته من الخادم ثابتة حتى يُحمَّل منطقه حين يقترب
 * من الشاشة (ترتيب الصفحة وزر الحجز والتحميل المؤجل في 24-diagram-booking).
 */

const HOME = "0 0 640 384";
const Z7_NAME = "عضلات السيارة والدركسون الأمامية";

/** مسودة منتقي السيارة كما يحفظها src/lib/current-vehicle.ts: هايلكس من القائمة بجيلها */
const HILUX_DRAFT = { mode: { kind: "list" }, brand: "تويوتا", slug: "toyota-hilux", generationId: "toyota-hilux-an110", year: "", otherText: "" };

function watchConsole(page: Page): string[] {
  const issues: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || /hydrat/i.test(msg.text())) issues.push(msg.type() + ": " + msg.text());
  });
  page.on("pageerror", (error) => issues.push("pageerror: " + error.message));
  return issues;
}

/**
 * سيارة العميل الحالية في الجلسة قبل تحميل أي صفحة، ومعها علامة شكلها كما يكتبهما التطبيق
 * (src/lib/vehicle-shape.ts): الصفحة تبدأ بشريحة السيارة لا بالمنتقي المفتوح.
 */
async function seedVehicle(context: BrowserContext, draft: unknown): Promise<void> {
  await context.addInitScript((raw) => {
    // الصفحة الفارغة (about:blank) بلا تخزين للموقع
    if (window.location.protocol === "about:") return;
    if (!window.sessionStorage.getItem("td-current-vehicle")) {
      window.sessionStorage.setItem("td-current-vehicle", raw);
      window.sessionStorage.setItem("td-vehicle-shape", "chip");
    }
  }, JSON.stringify(draft));
}

/**
 * المخطط التفاعلي بعد أن حلّ مكان نسخة الخادم: نسخة واحدة وأزرار نقاطه أزرار حقيقية. منطقه يُحمَّل حين
 * يقترب من الشاشة، فيُقرَّب أولاً (تمرير من الصفحة نفسها: نسخة الخادم تُستبدل في أي لحظة).
 */
async function hydratedDiagram(page: Page): Promise<Locator> {
  if ((await page.locator('.dg-lazy[data-diagram="live"]').count()) === 0) {
    await page.evaluate(() => document.querySelector("section.tdd")?.scrollIntoView({ block: "nearest" }));
  }
  await expect(page.locator('.parts-dg .dg-lazy[data-diagram="live"]')).toHaveCount(1, { timeout: 60_000 });
  const dg = page.locator(".parts-dg section.tdd");
  await expect(dg.locator("button.zone-tab")).toHaveCount(10);
  await expect(page.locator("section.tdd")).toHaveCount(1);
  return dg;
}

const viewBox = (dg: Locator): Promise<string | null> => dg.locator("svg.car").getAttribute("viewBox");

async function noHorizontalOverflow(page: Page): Promise<void> {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, "تمرير أفقي في الصفحة").toBeLessThanOrEqual(0);
}

test("صفحة القطع بلا سيارة مختارة: المخطط بعشر نقاط وباسم الهيكل الافتراضي", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ar-SA" });
  const page = await context.newPage();
  const issues = watchConsole(page);
  await page.goto("/parts");
  const dg = await hydratedDiagram(page);

  await expect(dg.getByRole("heading", { level: 2, name: "مخطط السيارة" })).toBeVisible();
  await expect(dg.locator(".dg-car")).toHaveText("سيدان متوسطة");
  await expect(dg.getByRole("group", { name: "طبقات المخطط" }).getByRole("button")).toHaveCount(5);
  await expect(dg.getByRole("group", { name: "نقاط المخطط" }).getByRole("button")).toHaveCount(10);
  await expect(dg.locator(".dg-view")).toHaveCount(0);
  await expect(dg.locator("svg.car")).toHaveAttribute("viewBox", HOME);
  expect(await dg.innerText()).not.toMatch(/ريال|ر\.س|﷼|السعر|سعر|المخزون/);
  await expect(page.locator("main")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveCount(1);
  expect(new URL(page.url()).hash).toBe("");
  // المخطط بعد البحث وقبل الأنظمة (برومت v2.1، القسم 7)
  const tops = await page.evaluate(() => [".parts-search", ".parts-dg", "#systems-title"].map((s) => document.querySelector(s)!.getBoundingClientRect().top));
  expect(tops[0]).toBeLessThan(tops[1]);
  expect(tops[1]).toBeLessThan(tops[2]);
  await noHorizontalOverflow(page);
  expect(issues).toEqual([]);
  await context.close();
});

for (const width of [390, 1280]) {
  test("صفحة القطع على عرض " + width + ": بيك أب العميل، والنقطة في الرابط وترجع مفتوحة بعد صفحة القطعة", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, locale: "ar-SA" });
    await seedVehicle(context, HILUX_DRAFT);
    const page = await context.newPage();
    const issues = watchConsole(page);

    // رسم البيك أب كما يعرضه الدليل الحي، ورسم الهيكل الافتراضي للمقارنة
    await page.goto("/styleguide/diagram?body=pickup");
    await expect(page.locator("section.tdd button.zone-tab")).toHaveCount(10, { timeout: 60_000 });
    const pickupDrawing = await page.locator("section.tdd svg.car").innerHTML();
    await page.goto("/styleguide/diagram");
    await expect(page.locator("section.tdd button.zone-tab")).toHaveCount(10, { timeout: 60_000 });
    const sedanDrawing = await page.locator("section.tdd svg.car").innerHTML();
    expect(pickupDrawing).not.toBe(sedanDrawing);

    await page.goto("/parts");
    // الصفحة تبدأ بشريحة السيارة (علامة الشكل)، لا بالمنتقي المفتوح
    await expect(page.locator(".parts-vehicle .vehicle-field:not([data-pending]) .vchip")).toBeVisible();
    await expect(page.locator(".parts-vehicle .vpanel")).toHaveCount(0);
    const dg = await hydratedDiagram(page);
    // رأس المخطط باسم سيارة العميل لا باسم الهيكل، والرسم رسم البيك أب
    await expect(dg.locator(".dg-car")).toContainText("هايلكس");
    await expect(dg.locator(".dg-car")).toContainText("تويوتا");
    await expect(dg.locator(".dg-car")).not.toContainText("سيدان");
    await expect.poll(() => dg.locator("svg.car").innerHTML()).toBe(pickupDrawing);
    await expect(dg.locator("svg.car")).toHaveAttribute("viewBox", HOME);

    // فتح النقطة 7: في الرابط بلا دخول جديد في سجل التصفح
    const entries = await page.evaluate(() => window.history.length);
    await dg.getByRole("button", { name: new RegExp(Z7_NAME) }).click();
    await expect(dg).toHaveAttribute("data-zone", "z7");
    await expect(page).toHaveURL(/\/parts#dg-z7$/);
    expect(await page.evaluate(() => window.history.length)).toBe(entries);
    await expect.poll(() => viewBox(dg)).not.toBe(HOME);
    // قائمة النقاط على الجوال أطول من الشاشة: بعد الضغط يدخل الرسم المكبَّر الشاشة ومعه بطاقات القطع
    await expect(dg.locator(".dg-stage")).toBeInViewport({ ratio: 0.95 });
    await expect(dg.locator(".tray .pcard").first()).toBeInViewport({ ratio: 0.5 });
    await noHorizontalOverflow(page);

    // اختيار قطعة يبقى
    const card = dg.locator(".tray .pcard").nth(1);
    const key = (await card.getAttribute("data-part")) ?? "";
    expect(key).not.toBe("");
    await card.locator(".psel").click();
    await expect(dg).toHaveAttribute("data-part", key);
    await page.waitForTimeout(600);
    await expect(dg).toHaveAttribute("data-part", key);
    await expect(dg).toHaveAttribute("data-zone", "z7");
    await expect(page).toHaveURL(/\/parts#dg-z7$/);
    const zoomedFrame = await viewBox(dg);
    expect(zoomedFrame).not.toBe(HOME);
    await noHorizontalOverflow(page);

    // رابط البطاقة يفتح صفحة القطعة
    await card.getByRole("link").click();
    await page.waitForURL((url) => url.pathname === "/parts/" + key, { timeout: 60_000 });
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toBeVisible();

    // الرجوع: النقطة 7 مفتوحة من جديد، ونسخة واحدة من المخطط
    await page.goBack();
    await expect(page).toHaveURL(/\/parts#dg-z7$/);
    const back = await hydratedDiagram(page);
    await expect(back).toHaveAttribute("data-zone", "z7");
    await expect(back.getByRole("heading", { level: 3, name: Z7_NAME })).toBeVisible();
    await expect(back.locator(".tray .pcard").first()).toBeVisible();
    await expect.poll(() => viewBox(back)).not.toBe(HOME);
    await expect(back.locator(".dg-car")).toContainText("هايلكس");
    await noHorizontalOverflow(page);

    // «كل النقاط»: الرابط يرجع بلا نقطة والمسار نفسه
    await back.getByRole("button", { name: "كل النقاط" }).click();
    await expect(back).not.toHaveAttribute("data-zone");
    await expect.poll(() => page.url()).toMatch(/\/parts$/);
    await expect.poll(() => viewBox(back)).toBe(HOME);
    await noHorizontalOverflow(page);

    // رابط مباشر لنقطة وسيارة العميل محفوظة: الهيكل يتبدل بعد التحميل والنقطة تبقى مفتوحة وفي الرابط.
    // الصفحة الآن /parts، والانتقال لنفس الرابط بجزء آخر بعد # لا يحمّلها من جديد: صفحة فارغة قبله
    await page.goto("about:blank");
    await page.goto("/parts#dg-z9");
    const direct = await hydratedDiagram(page);
    await expect(direct.locator(".dg-car")).toContainText("هايلكس");
    await expect(direct).toHaveAttribute("data-zone", "z9");
    await expect(direct.getByRole("heading", { level: 3, name: "الفرامل" })).toBeVisible();
    await expect.poll(() => direct.locator("svg.car").innerHTML()).toBe(pickupDrawing);
    await expect.poll(() => viewBox(direct)).not.toBe(HOME);
    await page.waitForTimeout(400);
    await expect(direct).toHaveAttribute("data-zone", "z9");
    await expect(page).toHaveURL(/\/parts#dg-z9$/);
    await expect(direct.locator(".dg-stage")).toBeInViewport({ ratio: 0.9 });
    await noHorizontalOverflow(page);

    expect(issues).toEqual([]);
    await context.close();
  });
}

test("رابط مباشر لنقطة يفتحها والرسم ظاهر، والرابط اليدوي يفتح ويغلق، وروابط الصفحة الأخرى لا تُمس", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ar-SA" });
  const page = await context.newPage();
  const issues = watchConsole(page);

  await page.goto("/parts?from=test#dg-z7");
  const dg = await hydratedDiagram(page);
  await expect(dg).toHaveAttribute("data-zone", "z7");
  await expect(dg.getByRole("heading", { level: 3, name: Z7_NAME })).toBeVisible();
  await expect.poll(() => viewBox(dg)).not.toBe(HOME);
  await expect(dg.locator(".dg-stage")).toBeInViewport({ ratio: 0.9 });
  // إغلاقها يزيل النقطة ويبقي المسار والاستعلام
  await dg.getByRole("button", { name: "كل النقاط" }).click();
  await expect(dg).not.toHaveAttribute("data-zone");
  await expect.poll(() => page.url()).toMatch(/\/parts\?from=test$/);

  // تعديل يدوي للرابط: يفتح، ثم نقطة أخرى، ثم يغلق
  await page.evaluate(() => {
    window.location.hash = "#dg-z2";
  });
  await expect(dg).toHaveAttribute("data-zone", "z2");
  await page.evaluate(() => {
    window.location.hash = "#dg-z9";
  });
  await expect(dg).toHaveAttribute("data-zone", "z9");
  await page.evaluate(() => {
    window.location.hash = "";
  });
  await expect(dg).not.toHaveAttribute("data-zone");
  await expect.poll(() => viewBox(dg)).toBe(HOME);

  // رابط غير معروف، ورابط قسم آخر في الصفحة: المخطط لا يفتح شيئاً ولا يمسح الرابط
  for (const hash of ["#dg-z77", "#sys-electrical"]) {
    await page.evaluate((h) => {
      window.location.hash = h;
    }, hash);
    await expect(dg).not.toHaveAttribute("data-zone");
    await dg.getByRole("button", { name: "التكييف", exact: true }).click();
    await expect(dg).toHaveAttribute("data-layer", "ac");
    await dg.getByRole("button", { name: "الكل", exact: true }).click();
    await expect(dg).toHaveAttribute("data-layer", "all");
    expect(new URL(page.url()).hash).toBe(hash);
  }

  expect(issues).toEqual([]);
  await context.close();
});

test("رابط مباشر لنقطة على الجوال: الرسم المكبَّر داخل الشاشة تحت الهيدر بعد اكتمال التحميل", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "ar-SA" });
  const page = await context.newPage();
  const issues = watchConsole(page);

  await page.goto("/parts#dg-z7");
  const dg = await hydratedDiagram(page);
  await expect(dg).toHaveAttribute("data-zone", "z7");
  await expect.poll(() => viewBox(dg)).not.toBe(HOME);
  await expect(dg.locator(".dg-stage")).toBeInViewport({ ratio: 0.95 });
  await expect(dg.locator(".tray .pcard").first()).toBeInViewport({ ratio: 0.5 });
  expect(issues).toEqual([]);
  await context.close();
});

test("العميل يغيّر سيارته والنقطة مفتوحة: الرسم يتبدل ويرجع كاملاً، والنقطة تُغلق وتخرج من الرابط", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ar-SA" });
  const page = await context.newPage();
  const issues = watchConsole(page);
  await page.goto("/parts");
  const dg = await hydratedDiagram(page);
  const sedanDrawing = await dg.locator("svg.car").innerHTML();

  await dg.getByRole("button", { name: /الكهرباء والبطارية/ }).click();
  await dg.locator(".tray .pcard .psel").first().click();
  await expect(dg).toHaveAttribute("data-zone", "z1");
  await expect(dg).toHaveAttribute("data-part", /.+/);
  await expect(page).toHaveURL(/\/parts#dg-z1$/);
  await dg.getByRole("button", { name: "الكهرباء", exact: true }).click();
  await expect(dg).toHaveAttribute("data-layer", "electrical");

  // السيارة الحالية كما يكتبها منتقي السيارة: المسودة في sessionStorage ثم إشعار التغيير
  await page.evaluate((raw) => {
    window.sessionStorage.setItem("td-current-vehicle", raw);
    window.dispatchEvent(new Event("td-local-change"));
  }, JSON.stringify(HILUX_DRAFT));

  await expect(dg.locator(".dg-car")).toContainText("هايلكس");
  await expect(page.locator("section.tdd")).toHaveCount(1);
  expect(await dg.locator("svg.car").innerHTML()).not.toBe(sedanDrawing);
  // الهيكل الجديد يبدأ من الرسم كاملاً بلا نقطة ولا قطعة، والطبقة المختارة تبقى، والرابط يتبع
  await expect(dg).not.toHaveAttribute("data-zone");
  await expect(dg).not.toHaveAttribute("data-part");
  await expect(dg).toHaveAttribute("data-layer", "electrical");
  await expect(dg.locator("svg.car")).toHaveAttribute("viewBox", HOME);
  await expect.poll(() => page.url()).toMatch(/\/parts$/);
  await expect(dg.locator(".dg-over .pin")).toHaveCount(0);

  // والنقطة تُفتح على الهيكل الجديد كالعادة
  await dg.getByRole("button", { name: /الكهرباء والبطارية/ }).click();
  await expect(dg).toHaveAttribute("data-zone", "z1");
  await expect(page).toHaveURL(/\/parts#dg-z1$/);
  await expect.poll(() => viewBox(dg)).not.toBe(HOME);

  expect(issues).toEqual([]);
  await context.close();
});

test("صفحة القطع بدون JavaScript: نسخة ظاهرة واحدة من المخطط فوق الأنظمة، وروابط نقاطها تصل قوائم قطعها", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false, locale: "ar-SA" });
  const page = await context.newPage();
  await page.goto((baseURL ?? "") + "/parts");
  const dg = page.locator("section.tdd:visible");
  await expect(dg).toHaveCount(1);
  expect(await dg.locator("svg.car").evaluate((svg) => svg.querySelectorAll("path, rect, circle, line, ellipse, polyline").length)).toBeGreaterThan(50);
  await expect(dg.locator(".zone-tabs a.zone-tab")).toHaveCount(10);
  const [dgBox, systemsBox] = await Promise.all([dg.boundingBox(), page.locator("#systems-title").boundingBox()]);
  expect(dgBox!.y + dgBox!.height).toBeLessThanOrEqual(systemsBox!.y);

  for (const zone of ["z7", "z1", "z10"]) {
    await dg.locator('.zone-tabs a.zone-tab[data-zone="' + zone + '"]').click();
    await expect(page).toHaveURL(new RegExp("#dg-" + zone + "$"));
    const list = dg.locator(".dg-static-zone:visible");
    await expect(list).toHaveCount(1);
    await expect(list).toHaveAttribute("id", "dg-" + zone);
    const links = list.locator(".dg-static-list a");
    expect(await links.count()).toBeGreaterThan(0);
    await expect(links.first()).toBeVisible();
    await expect(links.first()).toHaveAttribute("href", /^\/parts\/[a-z0-9_]+$/);
    await list.getByRole("link", { name: "كل النقاط" }).click();
  }
  await noHorizontalOverflow(page);
  await context.close();
});
