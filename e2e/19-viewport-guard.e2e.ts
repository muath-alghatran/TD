import { expect, test, type Page } from "@playwright/test";

/*
 * حارس نافذة العرض (docs/brief-v2.1.md §3). خلل سفاري في iOS 26 لا يتكرر في Chromium، فالاختبار
 * يحاكي قراءاته: يبدّل ما ترجعه window.visualViewport ثم يطلق حدثها، ويتحقق مما يكتبه الحارس.
 */

const MOBILE = { width: 390, height: 844 } as const;

/** يحاكي قراءات النافذة المرئية، ثم يطلق حدث resize عليها ليعيد الحارس الحساب */
async function fakeViewport(page: Page, values: { offsetTop?: number; scale?: number; height?: number }): Promise<void> {
  await page.evaluate((v) => {
    const viewport = window.visualViewport;
    if (!viewport) throw new Error("visualViewport غير مدعوم");
    for (const [key, value] of Object.entries(v)) {
      Object.defineProperty(viewport, key, { configurable: true, get: () => value });
    }
    viewport.dispatchEvent(new Event("resize"));
  }, values);
}

const rootShift = (page: Page) => page.evaluate(() => document.documentElement.style.getPropertyValue("--vv-shift"));
const translateOf = (page: Page, selector: string) => page.locator(selector).evaluate((el) => getComputedStyle(el).translate);

test.describe("حارس نافذة العرض", () => {
  test.use({ viewport: MOBILE });

  test("على الجهاز السليم لا يُكتب شيء، والشريط السفلي ملتصق بأسفل الشاشة", async ({ page }) => {
    await page.goto("/orders");
    const bar = page.locator(".tabbar");
    await expect(bar).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 600));
    await expect.poll(() => rootShift(page)).toBe("");
    // انتقالات React قد تترك على <html> سمة style فارغة، فالمقياس خلوّها من رمز الحارس
    expect((await page.locator("html").getAttribute("style")) ?? "").not.toContain("--vv-shift");
    expect(await translateOf(page, ".tabbar")).toBe("0px");
    const box = await bar.boundingBox();
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(MOBILE.height);
  });

  test("الحالة العالقة: الإزاحة تساوي offsetTop، وتُلغى والتركيز في خانة كتابة أو مع تكبير", async ({ page }) => {
    await page.goto("/orders");
    await expect(page.locator(".tabbar")).toBeVisible();

    // لوحة المفاتيح نزلت وoffsetTop ما رجع للصفر
    await fakeViewport(page, { offsetTop: 120 });
    await expect.poll(() => rootShift(page)).toBe("120px");
    expect(await translateOf(page, ".tabbar")).toBe("0px 120px");

    // تكبير بالإصبعين: النافذة المرئية مزاحة عمداً
    await fakeViewport(page, { offsetTop: 120, scale: 2 });
    await expect.poll(() => rootShift(page)).toBe("");
    await fakeViewport(page, { offsetTop: 120, scale: 1 });
    await expect.poll(() => rootShift(page)).toBe("120px");

    // رجعت النافذة لحالها
    await fakeViewport(page, { offsetTop: 0 });
    await expect.poll(() => rootShift(page)).toBe("");
    expect((await page.locator("html").getAttribute("style")) ?? "").not.toContain("--vv-shift");
  });

  test("شريط «أرسل طلب الحجز» يتبع الحارس، والكتابة في الملاحظات توقف الإزاحة", async ({ page }) => {
    await page.goto("/booking");
    const actionbar = page.locator(".actionbar");
    await expect(actionbar).toBeVisible();
    await fakeViewport(page, { offsetTop: 96 });
    await expect.poll(() => translateOf(page, ".actionbar")).toBe("0px 96px");

    // التركيز في خانة الملاحظات: لوحة المفاتيح ظاهرة وإزاحة النافذة سليمة
    await page.locator("#booking-notes").focus();
    await expect.poll(() => rootShift(page)).toBe("");
    // نزلت لوحة المفاتيح (خرج التركيز) والإزاحة بقيت عالقة
    await page.locator("#booking-notes").blur();
    await expect.poll(() => rootShift(page)).toBe("96px");
  });
});

test.describe("صفحة الفحص /styleguide/viewport", () => {
  test.use({ viewport: MOBILE });

  test("لا تُفهرس، وفيها عنوان واحد وخانة وشريط تجريبي وقراءات حية", async ({ page }) => {
    await page.goto("/styleguide/viewport");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1, name: "فحص نافذة العرض" })).toBeVisible();
    await expect(page.getByLabel("خانة كتابة للتجربة")).toBeVisible();

    const bar = page.locator(".vvlab-bar");
    await expect(bar).toBeVisible();
    const box = await bar.boundingBox();
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(MOBILE.height);

    const reading = (name: string) => page.locator(`[data-reading="${name}"]`);
    await expect(reading("innerHeight")).toHaveText(String(MOBILE.height));
    await expect(reading("visualViewport.height")).toHaveText(String(MOBILE.height));
    await expect(reading("visualViewport.offsetTop")).toHaveText("0");
    await expect(reading("visualViewport.scale")).toHaveText("1");
    await expect(reading("bar.bottom")).toHaveText(String(MOBILE.height));
    await expect(reading("bar.gap")).toHaveText("0");

    // القراءات تتبع التمرير
    await page.evaluate(() => window.scrollTo(0, 500));
    await expect(reading("scrollY")).toHaveText("500");
    await expect(reading("visualViewport.pageTop")).toHaveText("500");

    // أهداف اللمس 44 على الأقل: طرق العلاج وزر النسخ
    for (const target of [...(await page.locator(".vvlab .choice-opt").all()), page.getByRole("button", { name: "انسخ القراءات" })]) {
      const size = await target.boundingBox();
      expect(size?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    // لا تمرير أفقي
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("طرق العلاج الأربع تتبدل على الشريط التجريبي وحده", async ({ page }) => {
    await page.goto("/styleguide/viewport");
    const bar = page.locator(".vvlab-bar");
    const shift = () => bar.evaluate((el) => el.style.getPropertyValue("--vvlab-shift"));
    // الراديو مخفي بصرياً، فالضغط على بطاقته
    const pick = (name: string) => page.locator(".vvlab .choice-opt", { hasText: name }).click();
    await expect(page.locator('[data-reading="innerHeight"]')).toHaveText(String(MOBILE.height));

    // الافتراضي طريقة الموقع: إزاحة بمقدار offsetTop
    await expect(page.getByRole("radio", { name: /^إزاحة بمقدار offsetTop/ })).toBeChecked();
    await fakeViewport(page, { offsetTop: 120 });
    await expect.poll(shift).toBe("120px");
    await expect(page.locator('[data-reading="visualViewport.offsetTop"]')).toHaveText("120");
    expect(await bar.evaluate((el) => getComputedStyle(el).translate)).toBe("0px 120px");
    // والتركيز في الخانة: بلا إزاحة
    await page.getByLabel("خانة كتابة للتجربة").focus();
    await expect.poll(shift).toBe("");
    await expect(page.locator(".vvlab-focus")).toHaveText("التركيز في خانة كتابة");
    await page.getByLabel("خانة كتابة للتجربة").blur();
    await expect.poll(shift).toBe("120px");

    // بلا علاج
    await pick("بلا علاج");
    await expect.poll(shift).toBe("");
    await expect(bar).toHaveAttribute("data-treatment", "none");

    // التثبيت على حافة النافذة المرئية: offsetTop + height − innerHeight، وسالبة ولوحة المفاتيح ظاهرة
    await pick("تثبيت على حافة النافذة المرئية");
    await expect.poll(shift).toBe("120px");
    await fakeViewport(page, { offsetTop: 0, height: MOBILE.height - 300 });
    await expect.poll(shift).toBe("-300px");
    await fakeViewport(page, { offsetTop: 0, height: MOBILE.height });
    await expect.poll(shift).toBe("");

    // تحريك التمرير بعد الخروج من الخانة: بكسل واحد ثم رجوعه، والشريط بلا إزاحة
    await pick("تحريك التمرير بعد الخروج من الخانة");
    await page.evaluate(() => {
      const w = window as unknown as { __nudges: number };
      w.__nudges = 0;
      window.addEventListener("scroll", () => (w.__nudges += 1));
      document.getElementById("vvlab-field")?.focus({ preventScroll: true });
    });
    await expect(page.locator(".vvlab-focus")).toHaveText("التركيز في خانة كتابة");
    const before = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => {
      (window as unknown as { __nudges: number }).__nudges = 0;
      (document.activeElement as HTMLElement | null)?.blur();
    });
    await expect.poll(() => page.evaluate(() => (window as unknown as { __nudges: number }).__nudges)).toBeGreaterThanOrEqual(1);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
    await expect.poll(shift).toBe("");

    // حارس الموقع العام لم يتأثر بتبديل الطرق: رمزه على <html> يتبع قاعدته فقط
    await fakeViewport(page, { offsetTop: 64 });
    await expect.poll(() => rootShift(page)).toBe("64px");
    await expect(page.locator('[data-reading="--vv-shift"]')).toHaveText("64px");
  });

  test("زر «انسخ القراءات» ينسخ القراءات ومتصفح الجهاز", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/styleguide/viewport");
    await expect(page.locator('[data-reading="innerHeight"]')).toHaveText(String(MOBILE.height));
    await fakeViewport(page, { offsetTop: 120 });
    await expect(page.locator('[data-reading="visualViewport.offsetTop"]')).toHaveText("120");
    await page.getByRole("button", { name: "انسخ القراءات" }).click();
    await expect(page.getByRole("status")).toHaveText("انتسخت القراءات. الصقها في رسالة واتساب.");
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain("الطريقة: إزاحة بمقدار offsetTop");
    expect(text).toContain(`innerHeight: ${MOBILE.height}`);
    expect(text).toContain("visualViewport.offsetTop: 120");
    expect(text).toContain("bar.gap: ");
    expect(text).toContain("userAgent: ");
  });
});

test("بدون JavaScript: الأشرطة بوضعها المعتاد، وصفحة الفحص ظاهرة", async ({ browser }) => {
  const context = await browser.newContext({ viewport: MOBILE, javaScriptEnabled: false, locale: "ar-SA" });
  const page = await context.newPage();
  const bottomOf = async (selector: string) => {
    const box = await page.locator(selector).boundingBox();
    return Math.round((box?.y ?? 0) + (box?.height ?? 0));
  };

  await page.goto("/orders");
  await expect(page.locator(".tabbar")).toBeVisible();
  expect(await bottomOf(".tabbar")).toBe(MOBILE.height);
  expect(await page.locator("html").getAttribute("style")).toBeNull();

  await page.goto("/styleguide/viewport");
  await expect(page.getByRole("heading", { level: 1, name: "فحص نافذة العرض" })).toBeVisible();
  await expect(page.getByLabel("خانة كتابة للتجربة")).toBeVisible();
  await expect(page.locator(".vvlab-bar")).toBeVisible();
  expect(await bottomOf(".vvlab-bar")).toBe(MOBILE.height);
  await context.close();
});
