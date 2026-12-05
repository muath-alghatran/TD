import { expect, test } from "@playwright/test";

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

test("في اللوحة على الجوال: النزول لتفاصيل الطلب تمرير ناعم، وقفزة واحدة مع تقليل الحركة", async ({ browser }) => {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion });
    const page = await context.newPage();
    await page.goto("/admin");
    await page.getByRole("button", { name: "طلبات مثال" }).click();
    const card = page.locator(".adm-card").first();
    await card.scrollIntoViewIfNeeded();

    // سجّل كل موضع تمرير تمر به الصفحة بعد اختيار الطلب
    await page.evaluate(() => {
      const seen: number[] = [Math.round(window.scrollY)];
      (window as unknown as { __ys: number[] }).__ys = seen;
      const tick = () => {
        const y = Math.round(window.scrollY);
        if (seen[seen.length - 1] !== y) seen.push(y);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await card.click();
    await expect(page.locator(".adm-panel")).toBeVisible();
    await page.waitForTimeout(1500);

    const ys = await page.evaluate(() => (window as unknown as { __ys: number[] }).__ys);
    const start = ys[0];
    const end = ys[ys.length - 1];
    // التفاصيل تحت القائمة على الجوال، فالصفحة تنزل لها
    expect(end).toBeGreaterThan(start + 50);
    const between = ys.filter((y) => y !== start && y !== end).length;
    if (reducedMotion === "reduce") expect(between).toBe(0);
    else expect(between).toBeGreaterThan(3);
    await context.close();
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
