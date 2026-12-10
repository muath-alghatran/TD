import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * مخطط السيارة التفاعلي (برومت v2.0، القسم 5) على دليله الحي /styleguide/diagram: خمس طبقات وعشر نقاط،
 * التكبير، القطع وروابطها، لوحة المفاتيح، أهداف اللمس، وبدون JavaScript ومع تقليل الحركة.
 */

const PATH = "/styleguide/diagram";
const HOME = "0 0 640 384";
const Z7_NAME = "عضلات السيارة والدركسون الأمامية";
const ALIGNMENT_LAYER = "الميزان وعضلات السيارة";
const PRICE_WORDS = /ريال|ر\.س|﷼|SAR|السعر|سعر|متوفر|المخزون/;

/** أخطاء المتصفح وتحذيرات الترطيب أثناء الاختبار */
function watchConsole(page: Page): string[] {
  const issues: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || /hydrat/i.test(msg.text())) issues.push(msg.type() + ": " + msg.text());
  });
  page.on("pageerror", (error) => issues.push("pageerror: " + error.message));
  return issues;
}

/**
 * يفتح الدليل وينتظر المخطط التفاعلي: نسخة الخادم الثابتة تُستبدل به حين يُحمَّل منطقه (برومت v2.1،
 * القسم 7 — المخطط هنا أول الصفحة فيُحمَّل مع فتحها)، وأزرار النقاط تصير أزراراً حقيقية.
 */
async function openDiagram(page: Page, query = ""): Promise<Locator> {
  await page.goto(PATH + query);
  await expect(page.locator('.dg-lazy[data-diagram="live"]')).toHaveCount(1, { timeout: 60_000 });
  const dg = page.locator("section.tdd");
  await expect(dg.locator("button.zone-tab")).toHaveCount(10);
  return dg;
}

const viewBox = (dg: Locator): Promise<string | null> => dg.locator("svg.car").getAttribute("viewBox");

/** ينتظر حتى تقف الكاميرا (قراءتان متتاليتان متطابقتان) ويرجع الإطار */
async function settledViewBox(dg: Locator): Promise<string> {
  let last = "";
  await expect
    .poll(
      async () => {
        const now = (await viewBox(dg)) ?? "";
        const same = now === last;
        last = now;
        return same;
      },
      { intervals: [150], timeout: 5000 },
    )
    .toBe(true);
  return last;
}

async function noHorizontalOverflow(page: Page): Promise<void> {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, "تمرير أفقي في الصفحة").toBeLessThanOrEqual(0);
}

/** أصغر بُعد (عرضاً أو ارتفاعاً) بين أزرار وروابط المكوّن الظاهرة، مع وصف صاحبه */
async function smallestTarget(dg: Locator): Promise<{ size: number; who: string; count: number }> {
  return dg.evaluate((root) => {
    let size = Infinity;
    let who = "";
    let count = 0;
    for (const el of root.querySelectorAll<HTMLElement>("button, a")) {
      if (!el.checkVisibility()) continue;
      const box = el.getBoundingClientRect();
      count++;
      const min = Math.min(box.width, box.height);
      if (min < size) {
        size = min;
        who = el.className + " «" + (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30) + "» " + box.width.toFixed(1) + "×" + box.height.toFixed(1);
      }
    }
    return { size: Math.round(size * 10) / 10, who, count };
  });
}

for (const width of [1280, 390]) {
  test.describe("مخطط السيارة على عرض " + width, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    test("خمس طبقات وعشر نقاط، بلا أسعار ولا تبديل صورة، وعنوان واحد", async ({ page }) => {
      const issues = watchConsole(page);
      const dg = await openDiagram(page);

      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(dg.getByRole("heading", { level: 2, name: "مخطط السيارة" })).toBeVisible();
      await expect(dg.locator(".dg-car")).toHaveText("سيدان متوسطة");

      const chips = dg.getByRole("group", { name: "طبقات المخطط" }).getByRole("button");
      await expect(chips).toHaveText(["الكل", "الكهرباء", "التكييف", ALIGNMENT_LAYER, "الميكانيكا العامة"]);
      await expect(chips.first()).toHaveAttribute("aria-pressed", "true");

      const tabs = dg.getByRole("group", { name: "نقاط المخطط" }).getByRole("button");
      await expect(tabs).toHaveCount(10);
      await expect(dg.locator(".zone-tab-n")).toHaveText(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
      await expect(dg.locator(".dg-over .bal")).toHaveCount(10);

      // الرسم وما فوقه زخرفيان
      await expect(dg.locator("svg.car")).toHaveAttribute("aria-hidden", "true");
      await expect(dg.locator(".dg-over")).toHaveAttribute("aria-hidden", "true");
      await expect(dg.locator("svg.car")).toHaveAttribute("viewBox", HOME);
      expect(await dg.locator("svg.car").evaluate((svg) => svg.querySelectorAll("path, rect, circle, line, ellipse, polyline").length)).toBeGreaterThan(50);

      // لا أسعار ولا مخزون، والأرقام لاتينية
      const text = await dg.innerText();
      expect(text).not.toMatch(PRICE_WORDS);
      expect(text).not.toMatch(/[٠-٩۰-۹]/);

      // الآن لا صور للأجيال: لا تبديل «صورة / مخطط»
      await expect(dg.locator(".dg-view")).toHaveCount(0);
      await expect(dg.getByRole("button", { name: "صورة", exact: true })).toHaveCount(0);
      await expect(dg.getByRole("button", { name: "مخطط", exact: true })).toHaveCount(0);

      await expect(dg.locator(".dg-hint")).toHaveText("اضغط رقم النقطة وتطلع قطعها.");
      await noHorizontalOverflow(page);
      expect(issues).toEqual([]);
    });

    test("النقطة 7: تكبير عليها وبطاقات قطعها، والقطعة المختارة تبقى، و«كل النقاط» يرجع التركيز لزرها", async ({ page }) => {
      const issues = watchConsole(page);
      const dg = await openDiagram(page);
      const tab7 = dg.getByRole("button", { name: new RegExp(Z7_NAME) });

      await tab7.click();
      await expect(dg).toHaveAttribute("data-zone", "z7");
      await expect(page).toHaveURL(/#dg-z7$/);
      await expect.poll(() => viewBox(dg)).not.toBe(HOME);
      const frame = await settledViewBox(dg);
      expect(frame).not.toBe(HOME);
      // الإطار أضيق من الرسم كاملاً
      expect(Number(frame.split(" ")[2])).toBeLessThan(400);

      // قطعها بأشكالها، وكل بطاقة رابط لصفحة قطعتها
      await expect(dg.getByRole("group", { name: "نقاط المخطط" })).toBeHidden();
      const heading = dg.getByRole("heading", { level: 3, name: Z7_NAME });
      await expect(heading).toBeVisible();
      await expect(heading).toBeFocused();
      await expect(dg.locator(".dg-hint")).toHaveText("اضغط القطعة أو بطاقتها.");
      const cards = dg.locator(".tray .pcard");
      const count = await cards.count();
      expect(count).toBeGreaterThanOrEqual(3);
      await expect(dg.locator(".dg-over .pin")).toHaveCount(count);
      for (let i = 0; i < count; i++) {
        const card = cards.nth(i);
        expect(await card.locator(".tile-ic svg").evaluate((svg) => svg.childElementCount)).toBeGreaterThan(0);
        await expect(card.locator(".pname")).not.toBeEmpty();
        const link = card.getByRole("link");
        await expect(link).toHaveAttribute("href", /^\/parts\/[a-z0-9_]+$/);
        await expect(link).toHaveAccessibleName(/^افتح صفحة القطعة: .+/);
      }
      expect(await dg.innerText()).not.toMatch(PRICE_WORDS);
      await noHorizontalOverflow(page);

      // اختيار قطعة: موضعها يضيء ويبقى مضاءً
      const second = cards.nth(1);
      const key = await second.getAttribute("data-part");
      expect(key).toBeTruthy();
      await second.locator(".psel").click();
      await expect(dg).toHaveAttribute("data-part", key ?? "");
      await expect(second.locator(".psel")).toHaveAttribute("aria-pressed", "true");
      await expect(dg.locator('.dg-over .pin[data-s="sel"]')).toHaveCount(1);
      await expect(dg.locator(".dg-over .plabel")).toBeVisible();
      await expect(dg.locator(".dg-over .plabel")).toHaveText((await second.locator(".pname").innerText()).trim());
      await page.waitForTimeout(600);
      await expect(dg).toHaveAttribute("data-part", key ?? "");
      await expect(dg).toHaveAttribute("data-zone", "z7");
      await expect(page).toHaveURL(/#dg-z7$/);
      expect(Number((await settledViewBox(dg)).split(" ")[2])).toBeLessThan(400);
      await noHorizontalOverflow(page);

      // «كل النقاط»: الأزرار ترجع والتركيز على زر النقطة، والرسم كامل، والرابط بلا نقطة
      await dg.getByRole("button", { name: "كل النقاط" }).click();
      await expect(dg).not.toHaveAttribute("data-zone");
      await expect(dg).not.toHaveAttribute("data-part");
      await expect(dg.getByRole("group", { name: "نقاط المخطط" }).getByRole("button")).toHaveCount(10);
      await expect(tab7).toBeFocused();
      await expect(tab7).toHaveAttribute("aria-pressed", "false");
      await expect.poll(() => viewBox(dg)).toBe(HOME);
      await expect(dg.locator(".dg-over .pin")).toHaveCount(0);
      expect(new URL(page.url()).hash).toBe("");
      expect(issues).toEqual([]);
    });

    test("الطبقة تخفي أزرار نقاط الطبقات الأخرى وتطفئ بالوناتها", async ({ page }) => {
      const dg = await openDiagram(page);
      await dg.getByRole("button", { name: ALIGNMENT_LAYER, exact: true }).click();
      await expect(dg).toHaveAttribute("data-layer", "chassis");
      await expect(dg.getByRole("button", { name: ALIGNMENT_LAYER, exact: true })).toHaveAttribute("aria-pressed", "true");

      const tabs = dg.getByRole("group", { name: "نقاط المخطط" }).getByRole("button");
      await expect(tabs).toHaveCount(2);
      await expect(tabs).toHaveText([/عضلات السيارة والدركسون الأمامية/, /عضلات السيارة الخلفية/]);
      await expect(dg.locator('.dg-over .bal[data-s="on"]')).toHaveCount(2);
      await expect(dg.locator('.dg-over .bal[data-s="off"]')).toHaveCount(8);
      // الطبقة لا تحرّك الكاميرا
      await expect(dg.locator("svg.car")).toHaveAttribute("viewBox", HOME);
      await noHorizontalOverflow(page);

      await dg.getByRole("button", { name: "الكل", exact: true }).click();
      await expect(tabs).toHaveCount(10);
      await expect(dg.locator(".dg-over .bal[data-s]")).toHaveCount(0);

      // نقطة مفتوحة من طبقة أخرى تُغلق عند اختيار طبقة لا تخصها
      await dg.getByRole("button", { name: /الكهرباء والبطارية/ }).click();
      await expect(dg).toHaveAttribute("data-zone", "z1");
      await dg.getByRole("button", { name: ALIGNMENT_LAYER, exact: true }).click();
      await expect(dg).not.toHaveAttribute("data-zone");
      await expect(tabs).toHaveCount(2);
      await expect.poll(() => viewBox(dg)).toBe(HOME);
      expect(new URL(page.url()).hash).toBe("");
    });

    test("زر التكبير يغيّر الإطار ويُظهر «الرسم كامل»، وهو يرجّعه", async ({ page }) => {
      const dg = await openDiagram(page);
      const zoomIn = dg.getByRole("button", { name: "كبّر الرسم" });
      const zoomOut = dg.getByRole("button", { name: "صغّر الرسم" });
      const reset = dg.getByRole("button", { name: "الرسم كامل" });

      await expect(reset).toBeHidden();
      await expect(zoomOut).toBeDisabled();
      await expect(dg.locator(".dg-stage")).not.toHaveAttribute("data-zoomed");

      await zoomIn.click();
      await expect.poll(() => viewBox(dg)).toBe("120 72 400 240");
      await expect(reset).toBeVisible();
      await expect(zoomOut).toBeEnabled();
      await expect(dg.locator(".dg-stage")).toHaveAttribute("data-zoomed", "1");

      // الحد الأقصى 6 مرات: زر التكبير يتعطل عنده
      for (let i = 0; i < 3; i++) {
        await zoomIn.click();
        await settledViewBox(dg);
      }
      expect(await viewBox(dg)).toMatch(/ 106\.67 64$/);
      await expect(zoomIn).toBeDisabled();
      await zoomOut.click();
      await expect(zoomIn).toBeEnabled();
      await settledViewBox(dg);

      await reset.click();
      await expect.poll(() => viewBox(dg)).toBe(HOME);
      await expect(reset).toBeHidden();
      await expect(zoomOut).toBeDisabled();
      await noHorizontalOverflow(page);
    });

    test("لوحة المفاتيح وحدها تفتح النقطة وتغلقها", async ({ page }) => {
      const dg = await openDiagram(page);
      const tab7 = dg.locator('button.zone-tab[data-zone="z7"]');
      await dg.locator(".chip").first().focus();
      let reached = false;
      for (let i = 0; i < 30 && !reached; i++) {
        await page.keyboard.press("Tab");
        reached = await tab7.evaluate((el) => el === document.activeElement);
      }
      expect(reached, "زر النقطة 7 يصله Tab").toBe(true);
      // تركيز لوحة المفاتيح ظاهر
      expect(await tab7.evaluate((el) => getComputedStyle(el).outlineStyle !== "none" && parseFloat(getComputedStyle(el).outlineWidth) >= 2)).toBe(true);

      await page.keyboard.press("Enter");
      await expect(dg).toHaveAttribute("data-zone", "z7");
      await expect(dg.getByRole("heading", { level: 3, name: Z7_NAME })).toBeFocused();

      // من العنوان: Tab يمر على بطاقات القطع وروابطها، و Enter يختار القطعة
      const firstCard = dg.locator(".tray .pcard").first();
      let onCard = false;
      for (let i = 0; i < 8 && !onCard; i++) {
        await page.keyboard.press("Tab");
        onCard = await firstCard.locator(".psel").evaluate((el) => el === document.activeElement);
      }
      expect(onCard, "بطاقة القطعة يصلها Tab").toBe(true);
      await page.keyboard.press("Enter");
      await expect(dg).toHaveAttribute("data-part", (await firstCard.getAttribute("data-part")) ?? "");
      await page.keyboard.press("Tab");
      await expect(firstCard.getByRole("link")).toBeFocused();

      await page.keyboard.press("Escape");
      await expect(dg).not.toHaveAttribute("data-zone");
      await expect(tab7).toBeFocused();
      await expect.poll(() => viewBox(dg)).toBe(HOME);
      expect(new URL(page.url()).hash).toBe("");
    });

    test("لكل هيكل رسمه: الجيب الكبير والبيك أب غير السيدان المتوسطة", async ({ page }) => {
      const drawing = async (query: string, name: string): Promise<string> => {
        const dg = await openDiagram(page, query);
        await expect(dg.locator(".dg-car")).toHaveText(name);
        return dg.locator("svg.car").innerHTML();
      };
      const sedan = await drawing("", "سيدان متوسطة");
      const suv = await drawing("?body=suv-large", "SUV كبير");
      const pickup = await drawing("?body=pickup", "بيك أب");
      expect(sedan.length).toBeGreaterThan(2000);
      expect(suv).not.toBe(sedan);
      expect(pickup).not.toBe(sedan);
      expect(pickup).not.toBe(suv);
      await noHorizontalOverflow(page);
    });

    test("مع تقليل الحركة: التكبير يصل النقطة نفسها بلا حركة", async ({ page, browser }) => {
      const dg = await openDiagram(page);
      await dg.locator('button.zone-tab[data-zone="z7"]').click();
      await expect.poll(() => viewBox(dg)).not.toBe(HOME);
      const frame = await settledViewBox(dg);

      const context = await browser.newContext({ viewport: page.viewportSize() ?? undefined, reducedMotion: "reduce", locale: "ar-SA" });
      const calm = await context.newPage();
      const calmDg = await openDiagram(calm);
      await calmDg.locator('button.zone-tab[data-zone="z7"]').click();
      // بلا حركة: الإطار في مكانه مع أول قراءة بعد الضغطة
      expect(await viewBox(calmDg)).toBe(frame);
      await expect(calmDg).toHaveAttribute("data-zone", "z7");
      await calmDg.getByRole("button", { name: "كل النقاط" }).click();
      expect(await viewBox(calmDg)).toBe(HOME);
      await context.close();
    });

    test("بدون JavaScript: الرسم كامل من الخادم وأزرار النقاط روابط لقوائم قطعها", async ({ browser, baseURL }) => {
      const context = await browser.newContext({ viewport: { width, height: 844 }, javaScriptEnabled: false, locale: "ar-SA" });
      const page = await context.newPage();
      await page.goto((baseURL ?? "") + PATH);
      const dg = page.locator("section.tdd");
      await expect(dg).toHaveCount(1);
      expect(await dg.locator("svg.car").evaluate((svg) => svg.querySelectorAll("path, rect, circle, line, ellipse, polyline").length)).toBeGreaterThan(50);
      await expect(dg.locator("svg.car")).toBeVisible();
      await expect(dg.locator(".dg-over .bal")).toHaveCount(10);

      const controls = dg.locator(".zone-tabs .zone-tab");
      await expect(controls).toHaveCount(10);
      await expect(dg.locator(".zone-tabs a.zone-tab")).toHaveCount(10);
      await expect(dg.locator(".dg-static-zone:visible")).toHaveCount(0);
      await expect(page.locator('.dg-lazy[data-diagram="static"]')).toHaveCount(1);

      for (let n = 1; n <= 10; n++) {
        const link = dg.locator('.zone-tabs a.zone-tab[data-zone="z' + n + '"]');
        await expect(link).toHaveAttribute("href", "#dg-z" + n);
        await link.click();
        const list = dg.locator("#dg-z" + n);
        await expect(list).toBeVisible();
        await expect(dg.locator(".dg-static-zone:visible")).toHaveCount(1);
        const links = list.locator(".dg-static-list a");
        expect(await links.count()).toBeGreaterThan(0);
        for (const a of await links.all()) {
          await expect(a).toBeVisible();
          await expect(a).toHaveAttribute("href", /^\/parts\/[a-z0-9_]+$/);
        }
        await list.getByRole("link", { name: "كل النقاط" }).click();
        await expect(link).toBeVisible();
      }
      expect(await dg.innerText()).not.toMatch(PRICE_WORDS);
      await noHorizontalOverflow(page);
      await context.close();
    });
  });
}

test.describe("مخطط السيارة على الجوال (390)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("كل أزرار المكوّن وروابطه 44px على الأقل", async ({ page }) => {
    const dg = await openDiagram(page);
    const idle = await smallestTarget(dg);
    expect(idle.count).toBeGreaterThanOrEqual(5 + 10 + 10 + 1);
    expect(idle.size, idle.who).toBeGreaterThanOrEqual(44);

    await dg.getByRole("button", { name: ALIGNMENT_LAYER, exact: true }).click();
    const layered = await smallestTarget(dg);
    expect(layered.size, layered.who).toBeGreaterThanOrEqual(44);
    await dg.getByRole("button", { name: "الكل", exact: true }).click();

    await dg.locator('button.zone-tab[data-zone="z7"]').click();
    await expect(dg.locator(".tray .pcard").first()).toBeVisible();
    await settledViewBox(dg);
    const open = await smallestTarget(dg);
    expect(open.size, open.who).toBeGreaterThanOrEqual(44);
    await noHorizontalOverflow(page);

    await dg.getByRole("button", { name: "كبّر الرسم" }).click();
    await settledViewBox(dg);
    const zoomed = await smallestTarget(dg);
    expect(zoomed.size, zoomed.who).toBeGreaterThanOrEqual(44);
    await noHorizontalOverflow(page);
  });

  test("بطاقات القطع شريط أفقي واحد، والبطاقة التي في الوسط تضيء موضعها في الرسم", async ({ page }) => {
    const dg = await openDiagram(page);
    await dg.locator('button.zone-tab[data-zone="z7"]').click();
    const tray = dg.locator(".tray");
    const cards = tray.locator(".pcard");
    await expect(cards.first()).toBeVisible();
    await settledViewBox(dg);

    // صف واحد يُسحب أفقياً، والصفحة لا تتسع معه
    const shape = await tray.evaluate((el) => ({
      scrolls: el.scrollWidth > el.clientWidth + 4,
      tops: [...new Set(Array.from(el.children, (li) => Math.round(li.getBoundingClientRect().top)))].length,
    }));
    expect(shape).toEqual({ scrolls: true, tops: 1 });
    await noHorizontalOverflow(page);

    // سحب الشريط حتى تتوسطه البطاقة الثالثة
    const third = cards.nth(2);
    const key = await third.getAttribute("data-part");
    await tray.evaluate((el) => {
      const li = el.children[2];
      const a = li.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      el.scrollBy({ left: a.left + a.width / 2 - (b.left + b.width / 2), behavior: "instant" });
    });
    await expect(dg).toHaveAttribute("data-part", key ?? "");
    await expect(third).toHaveAttribute("data-s", "sel");
    await expect(dg.locator('.dg-over .pin[data-s="sel"]')).toHaveAttribute("data-part", key ?? "");

    // اختيار قطعة من الرسم يوسّط بطاقتها في الشريط
    const firstKey = await cards.first().getAttribute("data-part");
    await cards.first().locator(".psel").click();
    await expect(dg).toHaveAttribute("data-part", firstKey ?? "");
    await page.waitForTimeout(900);
    await expect(dg).toHaveAttribute("data-part", firstKey ?? "");
  });

  test("قبل التكبير تمرير الصفحة لا يتعطل فوق الرسم، وبعده يُسحب الرسم", async ({ page }) => {
    const dg = await openDiagram(page);
    const stage = dg.locator(".dg-stage");
    expect(await stage.evaluate((el) => getComputedStyle(el).touchAction)).toBe("pan-y");
    await dg.getByRole("button", { name: "كبّر الرسم" }).click();
    await expect(stage).toHaveAttribute("data-zoomed", "1");
    expect(await stage.evaluate((el) => getComputedStyle(el).touchAction)).toBe("none");
  });
});
