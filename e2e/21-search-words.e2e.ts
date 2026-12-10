import { expect, test, type Page } from "@playwright/test";

/**
 * كلمات السوق في بحث القطع (برومت v2.1، القسم 7): كل كلمة تنتهي بقطعة منشورة، أو وجهة (متجر
 * المفاتيح، حجز)، أو رسالة خارج النطاق — ولا واحدة بنتيجة فاضية. والكلمة القديمة لعضلات السيارة
 * مرادف بحث مخفي: توصل لنظامها ولا يكتبها الموقع في أي مكان.
 */
const OUT_OF_SCOPE = "القطعة هذي خارج اللي نوفره حالياً.";

/** الكلمة المخفية كما يكتبها العميل — في الاختبار وجدول search_aliases فقط */
const HIDDEN_WORD = "عفشة";
const HIDDEN_ROOT = /عفش/;

async function openSearch(page: Page) {
  await page.goto("/parts");
  const search = page.getByRole("searchbox");
  await expect(search).toBeVisible();
  return { search, hits: page.locator(".search-results .search-hit"), note: page.locator(".parts-search .scope-note") };
}

/**
 * كل ما تعرضه الصفحة: نصوصها (حتى المطوي) بلا السكربتات والأنماط، وأسماء العناصر وعناوينها،
 * وعنوان الصفحة ووصفها. قيمة حقل البحث نفسها خارجه: هي ما كتبه العميل لا ما كتبه الموقع.
 */
async function renderedText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const texts: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest("script, style, template")) continue;
      const text = node.textContent?.trim();
      if (text) texts.push(text);
    }
    const names = ["aria-label", "title", "alt", "placeholder", "href", "aria-description"];
    const named = [...document.querySelectorAll(names.map((n) => `[${n}]`).join(", "))].flatMap((el) =>
      names.map((name) => {
        const value = el.getAttribute(name) ?? "";
        // الروابط مرمّزة: تُفك حتى تُقرأ الكلمة لو كُتبت فيها
        try {
          return decodeURIComponent(value);
        } catch {
          return value;
        }
      }),
    );
    const description = document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";
    return [...texts, ...named, document.title, description].join("\n");
  });
}

test("«ريموت» و«مفتاح» و«بصمة» توصل لمتجر المفاتيح: وجهة باسمها، لا نتيجة فاضية", async ({ page }) => {
  const { search, hits, note } = await openSearch(page);
  for (const word of ["مفتاح", "بصمة", "مفتاح كامري", "ريموت"]) {
    await search.fill(word);
    await expect(hits, word).toHaveCount(1);
    await expect(hits.first(), word).toHaveAttribute("href", "/keys");
    await expect(hits.first().locator(".search-hit-name"), word).toHaveText("متجر المفاتيح");
    await expect(hits.first().locator(".tag"), word).toHaveText("متجر");
    await expect(note, word).toHaveCount(0);
  }
  await hits.first().click();
  await expect(page).toHaveURL(/\/keys$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("«كمبيوتر» يعطي حجز فحص الكهرباء والكمبيوتر، ولا يعرض الكمبروسر", async ({ page }) => {
  const { search, hits, note } = await openSearch(page);
  await search.fill("كمبيوتر");
  await expect(hits).toHaveCount(1);
  await expect(hits.first()).toHaveAttribute("href", "/booking?service=electrical-check");
  await expect(hits.first().locator(".search-hit-name")).toHaveText("فحص كهرباء وكمبيوتر");
  await expect(hits.first().locator(".tag")).toHaveText("حجز");
  await expect(page.locator(".search-results")).not.toContainText("كمبروسر");
  await expect(note).toHaveCount(0);

  // «ضفيرة» للحجز نفسه، و«وزن اذرعة» لحجز الميزان
  await search.fill("ضفيرة");
  await expect(hits.first()).toHaveAttribute("href", "/booking?service=electrical-check");
  await search.fill("وزن اذرعة");
  await expect(hits.first()).toHaveAttribute("href", "/booking?service=alignment");
  await expect(hits.first().locator(".search-hit-name")).toHaveText("ميزان أذرعة بالكمبيوتر");

  // الوجهة تفتح الحجز والخدمة مختارة فيه
  await search.fill("كمبيوتر");
  await hits.first().click();
  await expect(page).toHaveURL(/\/booking\?service=electrical-check$/);
  await expect(page.locator("main#main")).toContainText("فحص كهرباء وكمبيوتر");
});

test("الكلمة المخفية توصل لنظام الميزان وعضلات السيارة، والموقع لا يكتبها في أي مكان", async ({ page }) => {
  const { search, hits, note } = await openSearch(page);

  // حرفاً حرفاً كما يكتب العميل: ولا لحظة تظهر فيها الكلمة في نص أو اسم أو رابط
  await search.click();
  for (const letter of HIDDEN_WORD) {
    await page.keyboard.type(letter);
    expect(await renderedText(page), `بعد الحرف «${letter}»`).not.toMatch(HIDDEN_ROOT);
  }
  await expect(search).toHaveValue(HIDDEN_WORD);
  await expect(hits).toHaveCount(1);
  await expect(hits.first().locator(".search-hit-name")).toHaveText("الميزان وعضلات السيارة");
  await expect(hits.first()).toHaveAttribute("href", "/parts?system=chassis");
  await expect(note).toHaveCount(0);

  // بـ«ال» وبالهاء، وبالجمع، وداخل جملة، وبحرف زائد: الجواب نفسه، والكلمة لا تُردَّد
  for (const typed of ["العفشه", "عفشه", "العفشة", "عفشات", "قطع العفشة", "عفشةة"]) {
    await search.fill(typed);
    await expect(hits.first().locator(".search-hit-name"), typed).toHaveText("الميزان وعضلات السيارة");
    await expect(note, typed).toHaveCount(0);
    expect(await renderedText(page), typed).not.toMatch(HIDDEN_ROOT);
  }

  await hits.first().click();
  await expect(page).toHaveURL(/\/parts\?system=chassis$/);
  await expect(page.locator("#sys-chassis-title")).toBeFocused();
  expect(page.url()).not.toMatch(/q=/);
});

test("«عكس» و«صليب» و«بخاخات» قطع منشورة بصفحاتها، بلا سعر", async ({ page, request }) => {
  const { search, hits } = await openSearch(page);
  await search.fill("عكس");
  await expect(hits.first().locator(".search-hit-name")).toHaveText("عكس");
  await expect(hits.first().locator(".tag")).toHaveText("أفضل تطابق");
  await hits.first().click();
  await expect(page).toHaveURL(/\/parts\/cv_axle$/);
  await expect(page.getByRole("heading", { level: 1, name: "عكس" })).toBeVisible();
  await expect(page.locator("main#main")).toContainText("السعر بعد التأكيد");

  for (const [path, name] of [
    ["/parts/u_joint", "صليبة"],
    ["/parts/injectors", "بخاخات"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.locator("main#main")).toHaveCount(1);
  }

  // في المتجر داخل نظامها، وفي خريطة الموقع
  await page.goto("/parts?system=chassis");
  await expect(page.locator('#sys-chassis a[href="/parts/cv_axle"]')).toHaveCount(1);
  await expect(page.locator('#sys-chassis a[href="/parts/u_joint"]')).toHaveCount(1);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const key of ["cv_axle", "u_joint", "injectors"]) expect(sitemap, key).toContain(`/parts/${key}<`);
});

test("«سلندر» و«دفرنس» و«رنج»: رسالة خارج النطاق لا نتيجة فاضية", async ({ page }) => {
  const { search, hits, note } = await openSearch(page);
  for (const word of ["سلندر", "دفرنس", "رنج", "السلندر"]) {
    await search.fill(word);
    await expect(note, word).toHaveText(OUT_OF_SCOPE);
    await expect(hits, word).toHaveCount(0);
  }
});

test("الكلمة بـ«ال» وبالتاء المربوطة أو الهاء وبالهمزة: الجواب نفسه", async ({ page }) => {
  const { search, hits } = await openSearch(page);
  // قطع: أول نتيجة نفسها بكل كتابة
  for (const [typed, name] of [
    ["سفايف", "قماش أمامي"],
    ["السفايف", "قماش أمامي"],
    ["اذرعة", "مقص أمامي"],
    ["الأذرعه", "مقص أمامي"],
    ["أذرعة", "مقص أمامي"],
    ["صليب", "صليبة"],
    ["الصليبه", "صليبة"],
    ["ليات", "لي مكيف"],
    ["ماستر", "علبة فرامل"],
    ["بخاخات", "بخاخات"],
    ["البخاخات", "بخاخات"],
    ["battery", "بطارية"],
    ["عكوس", "عكس"],
  ]) {
    await search.fill(typed);
    await expect(hits.first().locator(".search-hit-name"), typed).toHaveText(name);
    await expect(hits.first().locator(".tag"), typed).toHaveText("أفضل تطابق");
  }
  // وجهات: الرابط نفسه بكل كتابة
  for (const [typed, href] of [
    ["ضفيرة", "/booking?service=electrical-check"],
    ["الضفيره", "/booking?service=electrical-check"],
    ["بصمة", "/keys"],
    ["البصمه", "/keys"],
    ["وزن الأذرعة", "/booking?service=alignment"],
  ]) {
    await search.fill(typed);
    await expect(hits.first(), typed).toHaveAttribute("href", href);
  }
});
