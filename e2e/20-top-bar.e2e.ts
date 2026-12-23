import { expect, test, type Locator, type Page } from "@playwright/test";
import { loginStaff } from "./admin-helpers";
import { loginLocal } from "./flows-helpers";

/**
 * الشريط العلوي الثابت على الجوال والآيباد (docs/brief-v2.1.md §4): الشعار وزرّا الوضع والحساب
 * أعلى كل شاشة حتى مع التمرير، وسهم الرجوع داخله في الصفحات الداخلية، وعنوان الصفحة h1 داخلها.
 * من 1024 لا شريط، والرأس العلوي كما هو.
 */

const BAR_H = 56;
const LOGO = "ترست درايف — الرئيسية";

function bar(page: Page): Locator {
  return page.locator("header.topbar");
}

/** العنصر كله داخل أعلى 56 بكسل من الشاشة، وهو الظاهر فعلاً في مكانه (لا شيء فوقه) */
async function expectInBar(page: Page, target: Locator, label: string): Promise<void> {
  await expect(target, label).toBeVisible();
  const box = await target.boundingBox();
  expect(box, label).not.toBeNull();
  if (!box) return;
  expect(box.y, `${label}: أعلى العنصر`).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height, `${label}: أسفل العنصر`).toBeLessThanOrEqual(BAR_H);
  expect(box.width, `${label}: عرض الهدف`).toBeGreaterThanOrEqual(44);
  expect(box.height, `${label}: ارتفاع الهدف`).toBeGreaterThanOrEqual(44);
  const onTop = await target.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit !== null && (el === hit || el.contains(hit));
  });
  expect(onTop, `${label}: ظاهر فوق المحتوى`).toBe(true);
}

async function expectBarTools(page: Page, label: string): Promise<void> {
  const top = bar(page);
  await expectInBar(page, top.getByRole("link", { name: LOGO }), `${label} الشعار`);
  await expectInBar(page, top.getByRole("button", { name: /^الوضع (الداكن|الفاتح)$/ }), `${label} زر الوضع`);
  await expectInBar(page, top.getByRole("link", { name: "دخول" }), `${label} زر الحساب`);
}

for (const width of [390, 820]) {
  test(`الشريط العلوي على ${width}: الشعار وزرّا الوضع والحساب ثابتة مع التمرير، وسهم الرجوع لمساره`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    const page = await context.newPage();

    // الرئيسية وصفحة تبويب وصفحتان داخليتان: قبل التمرير وبعد 1500 بكسل
    for (const path of ["/", "/orders", "/booking", "/parts/alternator"]) {
      await page.goto(path);
      await page.waitForLoadState("load");
      await expect(bar(page)).toHaveCount(1);
      await expectBarTools(page, `${path} أعلى الصفحة:`);
      await page.evaluate(() => window.scrollTo(0, 1500));
      await expectBarTools(page, `${path} بعد التمرير:`);
      const box = await bar(page).boundingBox();
      expect(box?.y, `${path} الشريط ملتصق بأعلى الشاشة`).toBe(0);
      expect(box?.height, `${path} ارتفاع الشريط`).toBe(BAR_H);
      // مكانه فوق المحتوى يحجزه العنصر الذي بعده مباشرة، لا حشوة على body (القرار 379). الرئيسية بلا حجز: صورتها تحته
      const reserve = await page.evaluate(() => ({
        bodyPad: getComputedStyle(document.body).paddingTop,
        space: document.querySelector("header.topbar + .topbar-space")?.getBoundingClientRect().height ?? null,
      }));
      expect(reserve.bodyPad, `${path} بلا حشوة على body`).toBe("0px");
      expect(reserve.space, `${path} حجز مكان الشريط`).toBe(path === "/" ? null : BAR_H);
      // الصفحات الداخلية فقط فيها سهم رجوع، وهو واحد في الصفحة كلها
      const backs = page.getByRole("link", { name: "رجوع", exact: true });
      await expect(backs, `${path} عدد أسهم الرجوع`).toHaveCount(path === "/booking" || path === "/parts/alternator" ? 1 : 0);
    }

    // سهم الرجوع داخل الشريط ويرجع للمسار الصحيح
    const back = bar(page).getByRole("link", { name: "رجوع", exact: true });
    await page.goto("/booking");
    await expectInBar(page, back, "/booking سهم الرجوع");
    await back.click();
    await page.waitForURL((url) => url.pathname === "/" && url.hash === "");

    await page.goto("/parts/alternator");
    await page.evaluate(() => window.scrollTo(0, 1500));
    await expectInBar(page, back, "/parts/alternator سهم الرجوع");
    await back.click();
    await page.waitForURL((url) => url.pathname === "/parts");

    await page.goto("/packages/patrol-2010-2024");
    await expect(back).toHaveAttribute("href", "/#packages");
    await back.click();
    await page.waitForURL((url) => url.pathname === "/" && url.hash === "#packages");

    await page.goto("/booking?package=patrol-2010-2024");
    await expect(back).toHaveAttribute("href", "/packages/patrol-2010-2024");
    await back.click();
    await page.waitForURL((url) => url.pathname === "/packages/patrol-2010-2024");

    // عنوان الصفحة نزل داخلها: h1 أول محتوى main بمقاس عناوين التبويبات
    for (const [path, title] of [
      ["/booking", "حجز موعد"],
      ["/booking?package=patrol-2010-2024", "طلب عرض"],
      ["/tow", "طلب سطحة"],
      ["/symptoms", "وش تحس في سيارتك؟"],
      ["/support", "الدعم والتواصل"],
    ] as const) {
      await page.goto(path);
      const h1 = page.locator("main#main h1");
      await expect(h1, path).toHaveCount(1);
      await expect(h1, path).toHaveText(title);
      await expect(h1, path).toHaveClass(/tab-title/);
      const first = await page.evaluate(() => {
        const main = document.getElementById("main");
        const firstText = main ? document.createTreeWalker(main, NodeFilter.SHOW_TEXT, (n) => ((n.textContent ?? "").trim() && n.parentElement?.closest("script") === null ? 1 : 3)).nextNode() : null;
        return firstText?.parentElement?.tagName ?? "";
      });
      expect(first, `${path}: أول نص في main هو العنوان`).toBe("H1");
      // العنوان تحت الشريط لا خلفه
      const box = await h1.boundingBox();
      expect(box?.y ?? 0, `${path}: العنوان تحت الشريط`).toBeGreaterThanOrEqual(BAR_H);
    }
    await context.close();
  });

  test(`الرئيسية على ${width}: الشريط شفاف فوق الصورة، ثم الشكل الثابت بلا أي حركة في المحتوى`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    await page.waitForLoadState("load");
    const top = bar(page);
    await expect(top).toHaveAttribute("data-hero", "over");

    const read = () =>
      page.evaluate(() => {
        const el = document.querySelector<HTMLElement>("header.topbar")!;
        const cs = getComputedStyle(el);
        const abs = (sel: string) => {
          const r = document.querySelector(sel)!.getBoundingClientRect();
          return Math.round((r.top + window.scrollY) * 100) / 100;
        };
        const logo = el.querySelector(".topbar-logo")!.getBoundingClientRect();
        const shield = el.querySelector(".topbar-logo img")!.getBoundingClientRect();
        return {
          background: cs.backgroundColor,
          line: cs.borderBottomColor,
          bodyPad: getComputedStyle(document.body).paddingTop,
          mediaTop: abs(".hero-media"),
          titleTop: abs(".hero-title"),
          visitTop: abs(".visit"),
          barHeight: el.getBoundingClientRect().height,
          logoWidth: logo.width,
          shieldEnd: Math.round(document.documentElement.clientWidth - shield.right),
          page: getComputedStyle(document.documentElement).backgroundColor,
        };
      });

    // فوق الصورة: شفاف وبلا خط، والصورة من أعلى الشاشة تحته
    const over = await read();
    expect(over.background).toBe("rgba(0, 0, 0, 0)");
    expect(over.line).toBe("rgba(0, 0, 0, 0)");
    expect(over.bodyPad).toBe("0px");
    expect(over.mediaTop).toBe(0);
    await expectBarTools(page, "فوق الصورة:");

    // بعد خروج الصورة من تحته: خلفية الصفحة وخط، والمحتوى في مكانه بالبكسل
    await page.evaluate(() => window.scrollTo(0, 1500));
    await expect(top).toHaveAttribute("data-hero", "past");
    await expect.poll(async () => (await read()).background, "خلفية الشريط تصير لون الصفحة").toBe(over.page);
    const past = await read();
    expect(past.line).not.toBe("rgba(0, 0, 0, 0)");
    for (const key of ["bodyPad", "mediaTop", "titleTop", "visitTop", "barHeight", "logoWidth"] as const) {
      expect(past[key], `${key} لا يتغير عند التحول`).toBe(over[key]);
    }
    // في الشكل الثابت الشعار على حافة هامش الشريط مثل كل الصفحات
    await page.goto("/orders");
    const gutter = await page.evaluate(() => {
      const shield = document.querySelector("header.topbar .topbar-logo img")!.getBoundingClientRect();
      return Math.round(document.documentElement.clientWidth - shield.right);
    });
    expect(past.shieldEnd, "الشعار لا يقفز بين الرئيسية بعد التمرير وبقية الصفحات").toBe(gutter);

    // الرجوع لأعلى الرئيسية يرجّع الشكل الشفاف
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, 1500));
    await expect(top).toHaveAttribute("data-hero", "past");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(top).toHaveAttribute("data-hero", "over");
    await context.close();
  });
}

for (const width of [1180, 1440]) {
  test(`على ${width}: لا شريط علوي، والرأس العلوي كما هو، وسهم الرجوع بجانب العنوان`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    for (const path of ["/", "/orders", "/booking", "/parts/alternator", "/keys"]) {
      await page.goto(path);
      await page.waitForLoadState("load");
      await expect(bar(page), `${path} الشريط العلوي مخفي`).toBeHidden();
      expect(await page.evaluate(() => getComputedStyle(document.body).paddingTop), `${path} بلا حشوة للشريط`).toBe("0px");
      const header = page.locator("header.site-header");
      await expect(header, path).toBeVisible();
      await expect(header.getByRole("link", { name: LOGO })).toBeVisible();
      await expect(header.getByRole("navigation", { name: "روابط الموقع" }).getByRole("link")).toHaveText([
        "الرئيسية",
        "قطع الغيار",
        "حجز موعد",
        "متجر المفاتيح",
        "طلباتي",
        "كراجي",
        "عن TD",
      ]);
      await expect(header.getByRole("button", { name: /^الوضع (الداكن|الفاتح)$/ })).toBeVisible();
      await expect(header.getByRole("link", { name: "دخول" })).toBeVisible();
      const box = await header.boundingBox();
      expect(box?.y, `${path} الرأس أعلى الشاشة`).toBe(0);
      expect(box?.height, `${path} ارتفاع الرأس`).toBe(65);
      // سهم رجوع واحد ظاهر في الصفحات الداخلية، بجانب العنوان لا في شريط
      const backs = page.getByRole("link", { name: "رجوع", exact: true });
      await expect(backs, `${path} عدد أسهم الرجوع`).toHaveCount(path === "/" || path === "/orders" ? 0 : 1);
    }
    await page.goto("/booking");
    await expect(page.locator(".page-head").getByRole("link", { name: "رجوع", exact: true })).toHaveAttribute("href", "/");
    await page.goto("/parts/alternator");
    await expect(page.locator(".back-row").getByRole("link", { name: "رجوع", exact: true })).toHaveAttribute("href", "/parts");
    await expect(page.locator(".back-row-label")).toHaveText("قطع الغيار");
    await context.close();
  });
}

test("بدون JavaScript: الشريط العلوي ظاهر وروابطه تشتغل", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of ["/", "/orders", "/booking"]) {
    await page.goto(path);
    const top = bar(page);
    await expect(top, path).toBeVisible();
    const box = await top.boundingBox();
    expect(box?.y, path).toBe(0);
    expect(box?.height, path).toBe(BAR_H);
    await expect(top.getByRole("link", { name: LOGO }), path).toHaveAttribute("href", "/");
    await expect(top.getByRole("button", { name: /^الوضع (الداكن|الفاتح)$/ }), path).toBeVisible();
    await expect(top.getByRole("link", { name: "دخول" }), path).toHaveAttribute("href", /^\/login/);
    await expect(top.locator(".topbar-wm img"), `${path}: الكلمتان محمّلتان`).toHaveCount(2);
  }
  // الرئيسية بلا JavaScript تبقى بشكل «فوق الصورة» بحبته وزرّيه، فتبقى مقروءة فوق المحتوى
  await page.goto("/");
  await expect(bar(page)).toHaveAttribute("data-hero", "over");
  // سهم الرجوع والشعار روابط حقيقية
  await page.goto("/booking");
  await bar(page).getByRole("link", { name: "رجوع", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await page.goto("/orders");
  await bar(page).getByRole("link", { name: "دخول" }).click();
  await page.waitForURL((url) => url.pathname === "/login");
  await bar(page).getByRole("link", { name: LOGO }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await context.close();
});

test("الشريط العلوي على 320: العناصر الأربعة في صف واحد بأهداف 44، وقائمة الحساب داخل الشاشة", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 700 } });
  const page = await context.newPage();
  await loginLocal(page, "0500000008");
  await page.goto("/parts/alternator");
  await page.waitForLoadState("load");
  const top = bar(page);
  const account = top.locator("summary");
  await expect(account).toBeVisible();
  const items = [
    top.getByRole("link", { name: "رجوع", exact: true }),
    top.getByRole("link", { name: LOGO }),
    top.getByRole("button", { name: /^الوضع (الداكن|الفاتح)$/ }),
    account,
  ];
  const boxes = [];
  for (const item of items) {
    await expectInBar(page, item, "320");
    boxes.push((await item.boundingBox())!);
  }
  // من اليمين لليسار بلا تراكب: كل عنصر ينتهي قبل أن يبدأ الذي يليه
  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i].x + boxes[i].width, `العنصر ${i + 1} لا يركب على ${i}`).toBeLessThanOrEqual(boxes[i - 1].x);
    expect(boxes[i].x).toBeGreaterThanOrEqual(0);
  }
  expect(boxes[0].x + boxes[0].width).toBeLessThanOrEqual(320);

  // قائمة الحساب تفتح تحت الشريط وكلها داخل الشاشة
  await account.click();
  const pop = top.locator(".user-pop");
  await expect(pop).toBeVisible();
  const popBox = (await pop.boundingBox())!;
  expect(popBox.x).toBeGreaterThanOrEqual(0);
  expect(popBox.x + popBox.width).toBeLessThanOrEqual(320);
  expect(popBox.y).toBeGreaterThanOrEqual(BAR_H - 8);
  await expect(pop.getByRole("link", { name: "طلباتي" })).toBeVisible();
  await context.close();
});

/** تبويبات الشريط السفلي بترتيبها (السلة معها من برومت v3.0 §4.3) */
const TABS = ["الرئيسية", "السلة", "طلباتي", "كراجي", "عن TD"];

for (const width of [320, 390, 820]) {
  test(`الشريط السفلي على ${width}: التبويبات الخمسة في صف واحد داخل الشريط، وآخرها يُضغط`, async ({ browser }) => {
    // التبويب الخامس كان يلتف إلى صف ثانٍ تحت حافة الشاشة حين بقيت شبكة الشريط بأربعة أعمدة (القرار 381)
    const height = 844;
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    for (const path of ["/", "/about"]) {
      await page.goto(path);
      await page.waitForLoadState("load");
      const nav = page.locator("nav.tabbar");
      await expect(nav, path).toBeVisible();
      const navBox = (await nav.boundingBox())!;
      expect(navBox.y + navBox.height, `${path} الشريط ملتصق بأسفل الشاشة`).toBe(height);
      const boxes = await nav.locator(".tab").evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { text: (el.textContent ?? "").trim(), x: r.left, y: r.top, w: r.width, h: r.height, onTop: hit !== null && (el === hit || el.contains(hit)) };
        }),
      );
      expect(
        boxes.map((b) => b.text),
        `${path} التبويبات بترتيبها`,
      ).toEqual(TABS);
      for (const [i, b] of boxes.entries()) {
        const label = `${path} تبويب «${b.text}»`;
        expect(b.y, `${label}: في صف التبويبات الواحد`).toBe(boxes[0].y);
        expect(b.y, `${label}: أعلاه داخل الشريط`).toBeGreaterThanOrEqual(navBox.y);
        expect(b.y + b.h, `${label}: أسفله داخل الشريط`).toBeLessThanOrEqual(navBox.y + navBox.height);
        expect(b.x, `${label}: داخل الشاشة من اليسار`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w, `${label}: داخل الشاشة من اليمين`).toBeLessThanOrEqual(width);
        expect(b.w, `${label}: عرض الهدف`).toBeGreaterThanOrEqual(44);
        expect(b.h, `${label}: ارتفاع الهدف`).toBeGreaterThanOrEqual(44);
        expect(b.w, `${label}: أعمدة متساوية`).toBeCloseTo(boxes[0].w, 0);
        expect(b.onTop, `${label}: ظاهر فوق المحتوى`).toBe(true);
        // الترتيب من اليمين: كل تبويب يسار الذي قبله
        if (i > 0) expect(b.x + b.w, `${label}: يسار الذي قبله`).toBeLessThanOrEqual(boxes[i - 1].x + 0.5);
      }
    }
    await page.goto("/");
    await page.locator("nav.tabbar").getByRole("link", { name: "عن TD" }).click();
    await expect(page).toHaveURL(/\/about$/);
    await context.close();
  });
}

test("لوحة التحكم: شريطها العلوي الخاص (لا شريط الموقع)، و«بيئة تجربة» أول المحتوى، وقائمة الحساب فوق المحتوى", async ({ browser }) => {
  // اللوحة لها شريط علوي وقائمة حساب مستقلان (src/components/admin/shell) وتفاصيلهما في e2e/30-admin-shell؛ هنا ما يخص
  // تكامل الشريطين: لا ‎header.topbar‎ الخاص بالموقع، ولا سهم رجوع، وشريط التجربة مرة واحدة، والقائمة تظهر فوق ما تحتها
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await loginStaff(page, "supervisor");
  await page.waitForLoadState("load");
  await expect(page.locator("header.topbar")).toHaveCount(0);
  await expect(page.locator("header.adm-bar")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "رجوع", exact: true })).toHaveCount(0);
  await expect(page.locator(".demo-bar")).toHaveCount(1);
  await expect(page.locator(".demo-bar")).toContainText("بيئة تجربة");
  const account = page.locator(".adm-bar .adm-user-btn");
  await expect(account).toBeVisible();
  const box = (await account.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await account.click();
  const panel = page.locator(".adm-user-panel");
  await expect(panel).toBeVisible();
  // القائمة الظاهرة في مكانها: ما تحت مركزها هي أو من داخلها
  const onTop = await panel.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit !== null && el.contains(hit);
  });
  expect(onTop).toBe(true);
  await context.close();
});
