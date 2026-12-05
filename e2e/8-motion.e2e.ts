import { expect, test, type Browser, type Page } from "@playwright/test";

/** العروض التي تكون فيها تفاصيل الطلب في اللوحة تحت القائمة: بطاقات الجوال وجدول الآيباد */
const ADMIN_STACKED = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
];

/**
 * يفتح اللوحة بطلبات المثال ويختار أول طلب، ويرجّع مواضع scrollY التي مرّت بها الصفحة من لحظة
 * الضغط، كل موضع مرة وبترتيبها: القفزة الواحدة موضعان (البداية والنهاية)، والتمرير الناعم
 * مواضع كثيرة بينهما.
 */
async function scrollStepsToRequestPanel(
  browser: Browser,
  viewport: { width: number; height: number },
  reducedMotion: "reduce" | "no-preference",
): Promise<number[]> {
  const context = await browser.newContext({ viewport, reducedMotion });
  const page = await context.newPage();
  await page.goto("/admin");
  await page.getByRole("button", { name: "طلبات مثال" }).click();
  // الظاهر من الاثنين: صف الجدول أو بطاقة الجوال
  const request = page.locator(".adm-list").getByRole("button").first();
  await expect(request).toBeVisible();

  await page.evaluate(() => {
    const steps: number[] = [];
    (window as unknown as { __steps: number[] }).__steps = steps;
    const tick = () => {
      if (steps[steps.length - 1] !== window.scrollY) steps.push(window.scrollY);
      requestAnimationFrame(tick);
    };
    document.addEventListener("click", () => tick(), { capture: true, once: true });
  });
  await request.click();
  await expect(page.locator("#adm-panel")).toBeInViewport();
  // أطول من مدة التمرير الناعم، فأي حركة بعد القفزة تُسجَّل
  await page.waitForTimeout(1000);

  const steps = await page.evaluate(() => (window as unknown as { __steps: number[] }).__steps);
  await context.close();
  return steps;
}

/**
 * هل يحرّك المتصفح التمرير الناعم أصلاً؟ بعض البيئات توقفه في المتصفح نفسه (مثل العلم
 * ‎--disable-smooth-scrolling‎)، وعندها كل تمرير قفزة ولا يُقاس فرق بين الوضعين.
 */
async function animatesSmoothScroll(page: Page): Promise<boolean> {
  await page.setContent('<div style="height: 4000px"></div>');
  return page.evaluate(async () => {
    const seen = new Set<number>();
    window.scrollTo({ top: 2000, behavior: "smooth" });
    const end = performance.now() + 400;
    while (performance.now() < end) {
      seen.add(window.scrollY);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return seen.size > 2;
  });
}

test("انتقال الصفحات: المحتوى يتلاشى ويصعد، والغطاء بمقاس الشاشة، وشريط التبويبات خارج الانتقال", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
  const page = await context.newPage();
  await page.goto("/garage");
  await expect(page.locator(".tabbar")).toHaveCSS("view-transition-name", "tabbar");

  // سجّل حركات الانتقال ومقاس غطائه أثناء التنقل
  await page.evaluate(() => {
    const seen: string[] = [];
    let width = -1;
    const w = window as unknown as { __vt: () => { names: string[]; width: number } };
    w.__vt = () => ({ names: seen, width });
    const tick = () => {
      for (const a of document.getAnimations()) {
        const pseudo = (a.effect as KeyframeEffect | null)?.pseudoElement ?? "";
        const name = (a as CSSAnimation).animationName;
        if (pseudo.startsWith("::view-transition") && name) {
          if (!seen.includes(name)) seen.push(name);
          width = Math.max(width, parseFloat(getComputedStyle(document.documentElement, "::view-transition").width));
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  await page.locator(".tabbar").getByRole("link", { name: "طلباتي" }).click();
  await page.waitForURL("**/orders");
  await expect(page.getByRole("heading", { level: 1, name: "طلباتي" })).toBeVisible();
  await page.waitForTimeout(400);

  const vt = await page.evaluate(() => (window as unknown as { __vt: () => { names: string[]; width: number } }).__vt());
  expect(vt.names).toEqual(expect.arrayContaining(["vt-fade-out", "vt-fade-in", "vt-rise"]));
  // في صفحة RTL لو تقلّص الغطاء إلى صفر تنزاح لقطات الانتقال خارج الشاشة
  expect(vt.width).toBe(390);
  await context.close();
});

test("مع تقليل الحركة يبقى التلاشي فقط", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/garage");
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __names: string[] }).__names = seen;
    const tick = () => {
      for (const a of document.getAnimations()) {
        const pseudo = (a.effect as KeyframeEffect | null)?.pseudoElement ?? "";
        const name = (a as CSSAnimation).animationName;
        if (pseudo.startsWith("::view-transition") && name && !seen.includes(name)) seen.push(name);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.locator(".tabbar").getByRole("link", { name: "طلباتي" }).click();
  await page.waitForURL("**/orders");
  await page.waitForTimeout(400);
  const names = await page.evaluate(() => (window as unknown as { __names: string[] }).__names);
  expect(names).toContain("vt-fade-in");
  expect(names).not.toContain("vt-rise");
  await context.close();
});

test("مع تقليل الحركة: اختيار طلب في اللوحة ينزل لتفاصيله بقفزة واحدة", async ({ browser }) => {
  for (const viewport of ADMIN_STACKED) {
    const steps = await scrollStepsToRequestPanel(browser, viewport, "reduce");
    // scrollY يصل قيمته النهائية مباشرة: موضع البداية ثم موضع النهاية، ولا شيء بينهما
    expect(steps, `عرض ${viewport.width}`).toHaveLength(2);
    expect(steps[1], `عرض ${viewport.width}`).toBeGreaterThan(steps[0]);
  }
});

test("بدون تقليل الحركة: النزول لتفاصيل الطلب في اللوحة يبقى ناعماً", async ({ browser, page }) => {
  test.skip(!(await animatesSmoothScroll(page)), "المتصفح في هذه البيئة لا يحرّك التمرير الناعم");
  for (const viewport of ADMIN_STACKED) {
    const steps = await scrollStepsToRequestPanel(browser, viewport, "no-preference");
    expect(steps.length, `عرض ${viewport.width}`).toBeGreaterThan(2);
    expect(steps.at(-1), `عرض ${viewport.width}`).toBeGreaterThan(steps[0]);
  }
});

test("ظهور الأقسام مع التمرير: ما في أول الشاشة ظاهر من البداية، والباقي يظهر مرة واحدة", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // تحت الشاشة فقط ينتظر الظهور، ولا شيء مخفي داخلها
  await expect.poll(() => page.locator(".will-reveal").count()).toBeGreaterThan(3);
  const hiddenInView = await page.evaluate(
    () => [...document.querySelectorAll(".will-reveal")].filter((el) => el.getBoundingClientRect().top < window.innerHeight * 0.9).length,
  );
  expect(hiddenInView).toBe(0);

  await page.evaluate(async () => {
    const height = document.documentElement.scrollHeight;
    for (let y = 0; y < height; y += 500) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  });
  await expect.poll(() => page.locator(".will-reveal").count(), { timeout: 5000 }).toBe(0);
  const invisible = await page.evaluate(
    () => [...document.querySelectorAll('[data-reveal], [data-reveal="grid"] > *')].filter((el) => getComputedStyle(el).opacity !== "1").length,
  );
  expect(invisible).toBe(0);
  await context.close();
});
