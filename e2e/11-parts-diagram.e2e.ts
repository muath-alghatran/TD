import { expect, test } from "@playwright/test";

test("مخطط السيارة: نقطتا الكهرباء والمكيف، والضغط على نقطة يفتح قطعها ويبقى الاختيار بعد الرجوع", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/parts");

  const diagram = page.locator(".parts-diagram");
  await expect(diagram.getByRole("heading", { level: 2, name: "مخطط السيارة" })).toBeVisible();
  const power = diagram.getByRole("button", { name: /الكهرباء والبطارية/ });
  const cabin = diagram.getByRole("button", { name: /المقصورة والتكييف/ });
  await expect(diagram.getByRole("button")).toHaveCount(2);
  await expect(power).toHaveAttribute("aria-pressed", "false");
  await expect(diagram.locator(".zone-parts")).toHaveCount(0);

  // منطقة الضغط حول كل نقطة في الرسم 44px على الأقل
  // (النقاط تدخل بحركة قصيرة بعد رسم السيارة، فننتظر مقاسها النهائي)
  await expect(diagram.locator(".node .hit")).toHaveCount(2);
  await expect
    .poll(() => diagram.locator(".node .hit").evaluateAll((els) => Math.min(...els.map((el) => Math.floor(el.getBoundingClientRect().width)))), {
      timeout: 5000,
    })
    .toBeGreaterThanOrEqual(44);

  // الزر: نقطة الكهرباء تفتح قطعها، والنقطة في الرابط
  await power.click();
  await expect(power).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/zone=Z4/);
  const list = diagram.locator(".zone-parts");
  await expect(list.getByRole("heading", { level: 3, name: "الكهرباء والبطارية" })).toBeVisible();
  // قارئ الشاشة يُبلَّغ بالنقطة المختارة وعدد أنواعها
  await expect(diagram.getByRole("status")).toHaveText(/^الكهرباء والبطارية: \d+ نوعاً$/);
  await expect(list.getByRole("link", { name: /^دينمو / })).toBeVisible();
  await expect(list.getByRole("link", { name: /كمبروسر مكيف/ })).toHaveCount(0);

  // الضغط على النقطة نفسها في الرسم يختار نقطة المكيف
  await diagram.locator(".node").nth(1).click();
  await expect(cabin).toHaveAttribute("aria-pressed", "true");
  await expect(power).toHaveAttribute("aria-pressed", "false");
  await expect(page).toHaveURL(/zone=Z5/);
  await expect(list.getByRole("heading", { level: 3, name: "المقصورة والتكييف" })).toBeVisible();
  await expect(list.getByRole("link", { name: /ماكينة قزاز/ })).toBeVisible();
  // بلا أسعار: كل صف «السعر بعد التأكيد»
  const rows = list.locator(".pcat-type");
  expect(await rows.count()).toBeGreaterThan(0);
  expect(await rows.locator(".pcat-type-price").evaluateAll((els) => [...new Set(els.map((el) => el.textContent?.trim()))])).toEqual(["السعر بعد التأكيد"]);

  // قطعة من القائمة تفتح بطاقتها، والرجوع يرجّع نفس النقطة
  await list.getByRole("link", { name: /كمبروسر مكيف/ }).click();
  await expect(page).toHaveURL(/part=ac_compressor&zone=Z5/);
  await expect(page.getByRole("heading", { level: 2, name: "كمبروسر مكيف" })).toBeVisible();
  await page.getByRole("button", { name: "كل القطع" }).click();
  await expect(page).toHaveURL(/\/parts\?zone=Z5$/);
  await expect(cabin).toHaveAttribute("aria-pressed", "true");
  await expect(list.getByRole("link", { name: /كمبروسر مكيف/ })).toBeVisible();
  await context.close();
});

test("مخطط السيارة بلوحة المفاتيح وبالوضع الليلي", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto("/parts");
  const diagram = page.locator(".parts-diagram");
  const cabin = diagram.getByRole("button", { name: /المقصورة والتكييف/ });
  await cabin.focus();
  await page.keyboard.press("Enter");
  await expect(cabin).toHaveAttribute("aria-pressed", "true");
  // النقطة المختارة بلون الحالة الحية (كهرماني في الليلي)، والرسم مخفي عن قارئ الشاشة
  await expect(diagram.locator(".node.is-on .core")).toHaveCSS("fill", "rgb(242, 179, 60)");
  await expect(diagram.locator("svg").first()).toHaveAttribute("aria-hidden", "true");
  // أول ما بعد الزرين هو قائمة القطع
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest(".zone-parts")))).toBe(true);
  await context.close();
});
