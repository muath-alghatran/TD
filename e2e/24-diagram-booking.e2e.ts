import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * المخطط أعلى صفحة القطع وزر «احجز فحص لهذي المنطقة» (برومت v2.1، القسم 7): ترتيب الأقسام الخمسة
 * من الخادم وبعد الترطيب، وزر الحجز لكل نقطة حسب جدولها، والرابط المباشر لنقطة، والتحميل المؤجل
 * لمنطق المخطط، وبدون JavaScript.
 */

const SIZES = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
] as const;

const BOOK = "احجز فحص لهذي المنطقة";
const Z1 = "الكهرباء والبطارية";
const Z4 = "المقصورة والتكييف";
const Z7 = "عضلات السيارة والدركسون الأمامية";
/** ملاحظة الحجز كما يكتبها zoneBookingNote في src/lib/diagram/zone-parts.ts */
const note = (zoneName: string): string => "فحص منطقة: " + zoneName;
const bookHref = (service: string, zoneName: string): string => `/booking?service=${service}&note=${encodeURIComponent(note(zoneName))}`;
const PRICE_WORDS = /ريال|ر\.س|﷼|SAR|السعر|سعر|المخزون/;
/** أقسام /parts الخمسة بترتيبها: المقدمة، منتقي السيارة، البحث، مخطط السيارة، الأنظمة والقطع */
const BLOCKS = [".parts-intro", ".parts-vehicle", ".parts-search", ".parts-dg", ".parts-store > section:has(#systems-title)"];
const JS_CHUNK = /\/_next\/static\/.*\.js(\?.*)?$/;

function watchConsole(page: Page): string[] {
  const issues: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || /hydrat|#421/i.test(msg.text())) issues.push(msg.type() + ": " + msg.text());
  });
  page.on("pageerror", (error) => issues.push("pageerror: " + error.message));
  return issues;
}

/** المخطط بعد أن حلّ منطقه التفاعلي مكان نسخة الخادم */
async function liveDiagram(page: Page): Promise<Locator> {
  await expect(page.locator('.dg-lazy[data-diagram="live"]')).toHaveCount(1, { timeout: 60_000 });
  const dg = page.locator("section.tdd");
  await expect(dg).toHaveCount(1);
  await expect(dg.locator("button.zone-tab")).toHaveCount(10);
  return dg;
}

/** يقرّب المخطط من الشاشة ليُحمَّل منطقه. نسخة الخادم تُستبدل في أي لحظة، فالتمرير من الصفحة نفسها */
async function nearDiagram(page: Page): Promise<void> {
  await page.evaluate(() => document.querySelector("section.tdd")?.scrollIntoView({ block: "nearest" }));
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** صناديق الأقسام الخمسة بإحداثيات الصفحة */
async function blockBoxes(page: Page): Promise<Box[]> {
  return page.evaluate((selectors) => {
    return selectors.map((selector) => {
      const el = document.querySelector(selector);
      if (!el) throw new Error("القسم غير موجود: " + selector);
      const box = el.getBoundingClientRect();
      const round = (n: number) => Math.round(n * 10) / 10;
      return { x: round(box.x + window.scrollX), y: round(box.y + window.scrollY), width: round(box.width), height: round(box.height) };
    });
  }, BLOCKS);
}

function expectInOrder(boxes: Box[]): void {
  for (let i = 1; i < boxes.length; i += 1) {
    expect(boxes[i].y, `${BLOCKS[i]} تحت ${BLOCKS[i - 1]}`).toBeGreaterThanOrEqual(boxes[i - 1].y + boxes[i - 1].height - 0.5);
  }
}

/** أسفل الشريط الثابت أعلى الشاشة: TopBar تحت 1024 و SiteHeader من 1024 */
async function barBottom(page: Page, width: number): Promise<number> {
  const bar = await page.locator(width < 1024 ? ".topbar" : ".site-header").boundingBox();
  return (bar?.y ?? 0) + (bar?.height ?? 0);
}

async function checkedServices(page: Page): Promise<string[]> {
  return page.locator(".svc-chip-name").allTextContents();
}

for (const size of SIZES) {
  test.describe("المخطط أعلى القطع على عرض " + size.width, () => {
    test.use({ viewport: size, locale: "ar-SA" });

    test("الأقسام الخمسة بترتيبها الجديد، من الخادم قبل الترطيب وبعده بالصناديق نفسها", async ({ browser }) => {
      // قبل الترطيب: ملفات JavaScript محجوبة، والسكربتات المضمّنة في <head> تعمل
      const blocked = await browser.newContext({ viewport: size, locale: "ar-SA" });
      await blocked.route(JS_CHUNK, (route) => route.abort());
      const before = await blocked.newPage();
      await before.goto("/parts", { waitUntil: "domcontentloaded" });
      await before.evaluate(() => document.fonts.ready);
      await expect(before.locator('.dg-lazy[data-diagram="static"] section.tdd')).toBeVisible();
      await expect(before.locator(".parts-vehicle .vehicle-field[data-pending] .vpanel")).toBeVisible();
      await expect(before.locator(".parts-search")).toBeVisible();
      await expect(before.locator(".parts-nojs")).toBeHidden();
      const serverBoxes = await blockBoxes(before);
      expectInOrder(serverBoxes);
      const serverHeight = await before.evaluate(() => document.documentElement.scrollHeight);
      await blocked.close();

      const context = await browser.newContext({ viewport: size, locale: "ar-SA" });
      const page = await context.newPage();
      const issues = watchConsole(page);
      await page.goto("/parts");
      await expect(page.locator(".vehicle-field:not([data-pending]) .vpanel .vbtn").first()).toBeVisible();
      await nearDiagram(page);
      await liveDiagram(page);
      await page.evaluate(() => document.fonts.ready);
      const liveBoxes = await blockBoxes(page);
      expectInOrder(liveBoxes);
      // لا قسم يتحرك ولا يتغير مقاسه حين يكتمل الترطيب ويُحمَّل منطق المخطط
      liveBoxes.forEach((box, i) => {
        for (const side of ["x", "y", "width", "height"] as const) expect(Math.abs(box[side] - serverBoxes[i][side]), `${BLOCKS[i]} ${side}`).toBeLessThanOrEqual(1);
      });
      expect(Math.abs((await page.evaluate(() => document.documentElement.scrollHeight)) - serverHeight)).toBeLessThanOrEqual(1);
      await expect(page.locator(".parts-nojs")).toHaveCount(0);
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator("h1")).toHaveCount(1);
      expect(issues).toEqual([]);
      await context.close();
    });

    test("النقطة 7: الزر تحت قطعها زراً ثانوياً، ويفتح الحجز و«فحص عضلات السيارة» مختارة واسم النقطة في الملاحظات", async ({ page }) => {
      const issues = watchConsole(page);
      await page.goto("/parts");
      await nearDiagram(page);
      const dg = await liveDiagram(page);
      await expect(dg.locator(".dg-book")).toHaveCount(0);

      await dg.getByRole("button", { name: new RegExp(Z7) }).click();
      await expect(dg).toHaveAttribute("data-zone", "z7");
      const book = dg.getByRole("link", { name: BOOK, exact: true });
      await expect(book).toHaveCount(1);
      await expect(book).toBeVisible();
      await expect(book).toHaveClass(/\bbtn\b/);
      await expect(book).toHaveClass(/\bbtn-secondary\b/);
      await expect(book).toHaveAttribute("href", bookHref("suspension-check", Z7));
      // تحت قائمة القطع، وهدف لمسه 44 على الأقل
      const [tray, box] = await Promise.all([dg.locator(".tray").boundingBox(), book.boundingBox()]);
      expect(box!.y).toBeGreaterThanOrEqual(tray!.y + tray!.height - 0.5);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
      // تركيز لوحة المفاتيح ظاهر
      await book.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(book).toBeFocused();
      expect(await book.evaluate((el) => getComputedStyle(el).outlineStyle !== "none" && parseFloat(getComputedStyle(el).outlineWidth) >= 2)).toBe(true);
      expect(await dg.innerText()).not.toMatch(PRICE_WORDS);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

      await book.click();
      await page.waitForURL((url) => url.pathname === "/booking", { timeout: 60_000 });
      await expect(page.locator(".svc-groups").getByRole("checkbox", { name: /^فحص عضلات السيارة/ })).toBeChecked();
      expect(await checkedServices(page)).toEqual(["فحص عضلات السيارة"]);
      await expect(page.locator(".svc-groups").getByRole("checkbox", { checked: true })).toHaveCount(1);
      await expect(page.getByLabel(/ملاحظات/)).toHaveValue(note(Z7));
      expect(issues).toEqual([]);
    });

    test("النقطة 1 لفحص الكهرباء، والنقطة 4 لكهرباء المكيف، والنقطة 5 وباقي الميكانيكا العامة بلا زر", async ({ page }) => {
      await page.goto("/parts");
      await nearDiagram(page);
      const dg = await liveDiagram(page);
      const open = async (zone: string): Promise<void> => {
        if (await dg.getAttribute("data-zone")) await dg.getByRole("button", { name: "كل النقاط" }).click();
        await dg.locator(`button.zone-tab[data-zone="${zone}"]`).click();
        await expect(dg).toHaveAttribute("data-zone", zone);
      };

      const expected: [string, string, string][] = [
        ["z1", "electrical-check", Z1],
        ["z2", "electrical-check", "الأنوار الأمامية"],
        ["z3", "electrical-check", "الأنوار الخلفية"],
        ["z4", "ac-electrical", Z4],
        ["z8", "suspension-check", "عضلات السيارة الخلفية"],
      ];
      for (const [zone, service, name] of expected) {
        await open(zone);
        await expect(dg.getByRole("heading", { level: 3, name, exact: true })).toBeVisible();
        await expect(dg.getByRole("link", { name: BOOK, exact: true })).toHaveAttribute("href", bookHref(service, name));
      }
      for (const zone of ["z5", "z6", "z9", "z10"]) {
        await open(zone);
        await expect(dg.locator(".tray .pcard").first()).toBeVisible();
        await expect(dg.locator(".dg-book")).toHaveCount(0);
        await expect(dg.getByRole("link", { name: BOOK })).toHaveCount(0);
      }

      // الرابطان يصلان الحجز والخدمة مختارة واسم النقطة في الملاحظات
      for (const [zone, serviceName, name] of [
        ["z1", "فحص كهرباء وكمبيوتر", Z1],
        ["z4", "كهرباء المكيف", Z4],
      ]) {
        if (!page.url().includes("/parts")) {
          await page.goto("/parts");
          await nearDiagram(page);
          await liveDiagram(page);
        }
        await open(zone);
        await dg.getByRole("link", { name: BOOK, exact: true }).click();
        await page.waitForURL((url) => url.pathname === "/booking", { timeout: 60_000 });
        expect(await checkedServices(page)).toEqual([serviceName]);
        await expect(page.getByLabel(/ملاحظات/)).toHaveValue(note(name));
      }
    });

    test("رابط مباشر ‎/parts#dg-z7‎: النقطة مفتوحة والرسم داخل الشاشة تحت الشريط العلوي ومعها زر الحجز", async ({ page }) => {
      const issues = watchConsole(page);
      await page.goto("/parts#dg-z7");
      const dg = await liveDiagram(page);
      await expect(dg).toHaveAttribute("data-zone", "z7");
      await expect(dg.getByRole("heading", { level: 3, name: Z7 })).toBeVisible();
      await expect.poll(() => dg.locator("svg.car").getAttribute("viewBox")).not.toBe("0 0 640 384");
      const stage = dg.locator(".dg-stage");
      await expect(stage).toBeInViewport({ ratio: 0.95 });
      await page.waitForTimeout(400);
      const [box, bar] = await Promise.all([stage.boundingBox(), barBottom(page, size.width)]);
      expect(box!.y, "الرسم تحت الشريط الثابت لا خلفه").toBeGreaterThanOrEqual(bar - 0.5);
      await expect(dg.getByRole("link", { name: BOOK, exact: true })).toHaveAttribute("href", bookHref("suspension-check", Z7));
      await expect(page).toHaveURL(/\/parts#dg-z7$/);
      expect(issues).toEqual([]);
    });

    test("بلا أخطاء ترطيب: ‎/parts‎ ورابط نقطة ونظام في الرابط والدليل الحي، والنظام المفتوح يدخل الشاشة والمخطط في مكانه", async ({ browser }) => {
      for (const path of ["/parts", "/parts#dg-z7", "/parts?system=chassis", "/styleguide/diagram"]) {
        const context = await browser.newContext({ viewport: size, locale: "ar-SA" });
        const page = await context.newPage();
        const issues = watchConsole(page);
        await page.goto(path);
        if (path === "/parts?system=chassis") {
          // قاعدة ظهور المخطط كما هي: يظهر مع النظام المفتوح. والنظام تحت المخطط فينزل له القادم
          await expect(page.locator(".sys-panel")).toHaveCount(1);
          await expect(page.locator("#sys-chassis-title")).toBeInViewport();
          const [panel, bar] = await Promise.all([page.locator("#sys-chassis").boundingBox(), barBottom(page, size.width)]);
          expect(panel!.y).toBeGreaterThanOrEqual(bar - 0.5);
          const boxes = await blockBoxes(page);
          expectInOrder(boxes);
        }
        await nearDiagram(page);
        await liveDiagram(page);
        await page.waitForTimeout(300);
        expect(issues, path).toEqual([]);
        await context.close();
      }
    });

    test("بدون JavaScript: المخطط فوق الأنظمة، وقائمة النقطة 7 فيها رابط الحجز، وقائمة النقطة 5 بلا رابط", async ({ browser, baseURL }) => {
      const context = await browser.newContext({ viewport: size, javaScriptEnabled: false, locale: "ar-SA" });
      const page = await context.newPage();
      await page.goto((baseURL ?? "") + "/parts#dg-z7");
      const dg = page.locator("section.tdd");
      await expect(dg).toHaveCount(1);
      const list = dg.locator("#dg-z7");
      await expect(list).toBeVisible();
      await expect(dg.locator(".dg-static-zone:visible")).toHaveCount(1);
      const book = list.getByRole("link", { name: BOOK, exact: true });
      await expect(book).toBeVisible();
      await expect(book).toHaveAttribute("href", bookHref("suspension-check", Z7));
      await expect(book).toHaveClass(/\bbtn-secondary\b/);
      const [links, box] = await Promise.all([list.locator(".dg-static-list").boundingBox(), book.boundingBox()]);
      expect(box!.y).toBeGreaterThanOrEqual(links!.y + links!.height - 0.5);
      expect(box!.height).toBeGreaterThanOrEqual(44);

      await page.goto((baseURL ?? "") + "/parts#dg-z5");
      await expect(dg.locator("#dg-z5")).toBeVisible();
      await expect(dg.locator("#dg-z5 .dg-static-list a").first()).toBeVisible();
      await expect(dg.locator("#dg-z5 .dg-book")).toHaveCount(0);
      // الجدول كله: ست نقاط لها رابط حجز وأربع بلا رابط
      await expect(dg.locator(".dg-static-zone .dg-book a")).toHaveCount(6);
      expect(await dg.innerText()).not.toMatch(PRICE_WORDS);

      // المخطط فوق الأنظمة، وحقل السيارة والبحث لا يظهران بلا JavaScript، والأنظمة مفتوحة كلها
      await expect(page.locator(".parts-vehicle .vehicle-field")).toBeHidden();
      await expect(page.locator(".parts-search")).toBeHidden();
      await expect(page.locator(".parts-nojs .sys-panel")).toHaveCount(4);
      await expect(page.locator(".parts-nojs")).toBeVisible();
      const tops = await page.evaluate(() => [".parts-intro", ".parts-dg", "#systems-title", ".parts-nojs"].map((s) => document.querySelector(s)!.getBoundingClientRect().top + window.scrollY));
      expect([...tops].sort((a, b) => a - b)).toEqual(tops);
      await context.close();
    });
  });
}

test.describe("التحميل المؤجل لمنطق المخطط", () => {
  // شاشة قصيرة: المخطط أبعد من 600px تحتها، فلا يُطلب منطقه عند التحميل
  test.use({ viewport: { width: 390, height: 300 }, locale: "ar-SA" });

  test("ملف المخطط لا يُطلب قبل أن يقترب من الشاشة، وضغطة زر نقطة في النسخة الثابتة تنتهي بها مفتوحة", async ({ page }) => {
    const issues = watchConsole(page);
    const scripts: string[] = [];
    let slow = false;
    page.on("request", (request) => {
      if (JS_CHUNK.test(request.url())) scripts.push(request.url());
    });
    // بعد التحميل الأول: ملفات JavaScript الجديدة تتأخر ثانيتين، فتقع الضغطة على النسخة الثابتة
    await page.route(JS_CHUNK, async (route) => {
      if (slow) await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.continue();
    });

    await page.goto("/parts", { waitUntil: "networkidle" });
    await expect(page.locator(".vehicle-field:not([data-pending])")).toHaveCount(1);
    await page.waitForTimeout(1000);
    const shell = page.locator('.dg-lazy[data-diagram="static"]');
    await expect(shell).toHaveCount(1);
    const top = await shell.locator("section.tdd").evaluate((el) => el.getBoundingClientRect().top);
    expect(top, "المخطط أبعد من 600px تحت الشاشة").toBeGreaterThan(300 + 600);
    await expect(shell.locator("a.zone-tab")).toHaveCount(10);
    const atLoad = scripts.length;
    expect(atLoad).toBeGreaterThan(0);

    slow = true;
    await shell.locator('a.zone-tab[data-zone="z7"]').click();
    // الضغطة وقعت والمنطق لم يصل بعد: النسخة الثابتة باقية والرابط لم يتغير
    await expect(page.locator('.dg-lazy[data-diagram="static"]')).toHaveCount(1);
    expect(new URL(page.url()).hash).toBe("");

    const dg = await liveDiagram(page);
    expect(scripts.length, "ملف منطق المخطط طُلب بعد الاقتراب لا قبله").toBeGreaterThan(atLoad);
    await expect(dg).toHaveAttribute("data-zone", "z7");
    await expect(dg.getByRole("heading", { level: 3, name: Z7 })).toBeFocused();
    await expect(page).toHaveURL(/\/parts#dg-z7$/);
    await expect(dg.getByRole("link", { name: BOOK, exact: true })).toBeVisible();
    await expect(dg.locator(".dg-stage")).toBeInViewport();
    expect(issues).toEqual([]);
  });

  test("إذا تعذّر تحميل منطق المخطط: زر النقطة يكمل برابطه إلى قائمة قطعها من نسخة الخادم وفيها زر الحجز", async ({ page }) => {
    let cut = false;
    await page.route(JS_CHUNK, (route) => (cut ? route.abort() : route.continue()));
    await page.goto("/parts", { waitUntil: "networkidle" });
    await expect(page.locator(".vehicle-field:not([data-pending])")).toHaveCount(1);
    const shell = page.locator('.dg-lazy[data-diagram="static"]');
    await expect(shell).toHaveCount(1);
    cut = true;
    await shell.locator('a.zone-tab[data-zone="z7"]').click();
    await expect(page.locator('.dg-lazy[data-diagram="failed"]')).toHaveCount(1, { timeout: 30_000 });
    await expect(page).toHaveURL(/\/parts#dg-z7$/);
    const list = page.locator("section.tdd #dg-z7");
    await expect(list).toBeVisible();
    await expect(list.locator(".dg-static-list a").first()).toHaveAttribute("href", /^\/parts\/[a-z0-9_]+$/);
    await expect(list.getByRole("link", { name: BOOK, exact: true })).toHaveAttribute("href", bookHref("suspension-check", Z7));
    await list.getByRole("link", { name: "كل النقاط" }).click();
    await expect(page.locator("section.tdd a.zone-tab").first()).toBeVisible();
  });

  test("طبقة ضُغطت في النسخة الثابتة تُختار بعد وصول المنطق، ومن رجع للصفحة يجد المخطط تفاعلياً من أول رسم", async ({ page }) => {
    let slow = false;
    await page.route(JS_CHUNK, async (route) => {
      if (slow) await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.goto("/parts", { waitUntil: "networkidle" });
    await expect(page.locator(".vehicle-field:not([data-pending])")).toHaveCount(1);
    const shell = page.locator('.dg-lazy[data-diagram="static"]');
    await expect(shell).toHaveCount(1);
    slow = true;
    await shell.getByRole("button", { name: "التكييف", exact: true }).click();
    const dg = await liveDiagram(page);
    await expect(dg).toHaveAttribute("data-layer", "ac");
    await expect(dg.getByRole("button", { name: "التكييف", exact: true })).toHaveAttribute("aria-pressed", "true");
    slow = false;

    // صفحة قطعة ثم رجوع: المنطق محمَّل في الجلسة، فلا نسخة ثابتة في الطريق
    await dg.locator('button.zone-tab[data-zone="z4"]').click();
    await dg.locator(".tray .pcard .pgo").first().click();
    await page.waitForURL((url) => /^\/parts\/[a-z0-9_]+$/.test(url.pathname), { timeout: 60_000 });
    await page.goBack();
    await expect(page).toHaveURL(/\/parts#dg-z4$/);
    const back = await liveDiagram(page);
    await expect(back).toHaveAttribute("data-zone", "z4");
  });
});
