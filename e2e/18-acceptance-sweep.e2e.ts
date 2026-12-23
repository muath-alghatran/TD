import { expect, test, type Page } from "@playwright/test";
import { SEARCH_ALIASES } from "../src/data/search-aliases";

/**
 * شرط القبول في برومت v2.0 (القسم 10): واجهة الزائر خالية من نوع المنشأة، ومن المصطلح القديم
 * لعضلات السيارة، ومن «مجانية» للسطحة، ومن الأرقام العربية. الأسعار تظهر متى حددها القائد (القرار 6)
 * فلا يُمنع نمط العملة، لكن ما بلا سعر يعرض «السعر بعد التأكيد» (آخر اختبارات الملف). الاختبار يمر على كل الصفحات العامة
 * مرتين — بعد الترطيب، وبدون JavaScript (ما يرسله الخادم) — ويقرأ كل نص في الصفحة: الظاهر
 * والمطوي وأسماء الأزرار والصور والعنوان والوصف.
 *
 * خارج المرور: لوحة التحكم التجريبية (/admin) لأن فيها حقل المبلغ الذي يكتبه المشرف، وصفحات
 * طلب العميل بعد اعتماده لأن فيها مبلغ طلبه هو. الدليل الحي (/styleguide) داخلي وغير مفهرس.
 */
const PUBLIC_PAGES = [
  "/",
  "/parts",
  "/parts?system=electrical",
  "/parts?system=ac",
  "/parts?system=chassis",
  "/parts?system=mechanics",
  "/parts#dg-z1",
  "/parts#dg-z7",
  "/parts/alternator",
  "/parts/front_arm",
  "/parts/ac_compressor",
  "/parts/brake_disc",
  "/keys",
  "/booking",
  "/booking?service=alignment",
  "/symptoms",
  "/tow",
  "/garage",
  "/orders",
  "/login",
  "/about",
  "/support",
  "/packages/landcruiser-2008-2015",
  "/packages/accord-2013-2017",
  "/packages/lexus-lx-2016-2019",
  "/packages/patrol-2010-2024",
  "/certificate/sample",
  "/verify/sample",
  "/privacy",
  "/returns",
  "/warranty",
  "/shipping-policy",
];

/** المصطلح القديم لعضلات السيارة لا يُكتب إلا في جدول مرادفات البحث: يُقرأ منه بجذره (بلا تائه) */
const HIDDEN_STEMS = SEARCH_ALIASES.filter((alias) => alias.hidden).map((alias) => alias.term.replace(/[ةه]$/, ""));

const BANNED: { pattern: RegExp; why: string }[] = [
  { pattern: /مؤسسة/, why: "نوع المنشأة لا يُكتب" },
  { pattern: new RegExp(HIDDEN_STEMS.join("|")), why: "المصطلح القديم لعضلات السيارة" },
  { pattern: /مجان/, why: "لا «مجاني» ولا «مجانية» (السطحة نصف قيمتها على المركز)" },
  { pattern: /مفتاحين|باقة/, why: "المنتج «طقم مفاتيح»" },
  // الأرقام لاتينية في كل الموقع (الاستثناء رسم لوحة السيارة وهو صورة لا نص)
  { pattern: /[٠-٩۰-۹]/, why: "الأرقام لاتينية 0-9" },
];

/**
 * كل نص في الصفحة: نصوص الجسم (حتى المطوي) بلا السكربتات والأنماط، وأسماء العناصر، والعنوان
 * والوصف. كل نص في سطر، حتى لا تلتصق نهاية عنصر ببداية الذي بعده فتتكوّن كلمة ليست في الصفحة.
 */
async function pageText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const texts: string[] = [];
    // بلا دالة تصفية في الـTreeWalker: المتصفح لا يشغّلها حين يكون JavaScript معطلاً في الصفحة
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest("script, style, template")) continue;
      const text = node.textContent?.trim();
      if (text) texts.push(text);
    }
    const named = [...document.body.querySelectorAll("[aria-label], [title], [alt], [placeholder]")].flatMap((el) =>
      ["aria-label", "title", "alt", "placeholder"].map((name) => el.getAttribute(name) ?? ""),
    );
    const description = document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";
    return [...texts, ...named, document.title, description].join("\n");
  });
}

function offences(text: string): string[] {
  return BANNED.flatMap(({ pattern, why }) => {
    const hit = pattern.exec(text);
    if (!hit) return [];
    const around = text.slice(Math.max(0, hit.index - 40), hit.index + 40).replace(/\s+/g, " ");
    return [`${why}: «…${around}…»`];
  });
}

for (const javaScriptEnabled of [true, false]) {
  test(`الصفحات العامة بلا كلمات ممنوعة ولا أرقام عربية (${javaScriptEnabled ? "بعد الترطيب" : "بدون JavaScript"})`, async ({ browser }) => {
    test.setTimeout(240_000);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled });
    const page = await context.newPage();
    const found: string[] = [];
    for (const path of PUBLIC_PAGES) {
      const res = await page.goto(path);
      // الانتقال بين جزأين بعد # في نفس الصفحة لا يطلب الصفحة من جديد، فلا رد له
      if (res) expect(res.status(), path).toBeLessThan(400);
      else expect(path, "بلا رد: يُقبل فقط لرابط جزء في نفس الصفحة").toContain("#");
      await page.waitForLoadState("load");
      if (javaScriptEnabled) await expect(page.locator("main#main")).toBeVisible();
      for (const offence of offences(await pageText(page))) found.push(`${path} — ${offence}`);
    }
    expect(found).toEqual([]);
    await context.close();
  });
}

test("ما بلا سعر يعرض «السعر بعد التأكيد» وما سعره يتبع السيارة يطلبها، وما سُعّر عاماً يظهر بأرقام لاتينية", async ({ page }) => {
  // /keys: أسعار الأطقم لجيل محدد فتطلب «اختر سيارتك لعرض السعر». /parts/alternator: دينمو وكالة بسعر عام (850 ر.س)
  for (const path of ["/keys", "/parts/alternator"]) {
    await page.goto(path);
    await page.waitForLoadState("load");
    const text = await pageText(page);
    const priced = /\d[\d,.]*\s*(?:ر\.\s?س|ريال)/.test(text);
    const pending = text.includes("السعر بعد التأكيد") || text.includes("اختر سيارتك لعرض السعر");
    expect(priced || pending, `${path}: سعر لاتيني أو «السعر بعد التأكيد» أو «اختر سيارتك لعرض السعر»`).toBe(true);
    expect(text, path).not.toMatch(/[٠-٩۰-۹]/);
  }
});

test("صورة المشاركة: رابطها في وسوم الصفحة فيه بصمة محتواها ويفتح الصورة", async ({ page, request }) => {
  // منصات المشاركة تحفظ الصورة برابطها: الرابط الثابت يُبقي الصورة السابقة في معاينة الروابط
  for (const path of ["/", "/keys", "/packages/patrol-2010-2024"]) {
    await page.goto(path);
    for (const tag of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
      const content = await page.locator(tag).getAttribute("content");
      expect(content, `${path} ${tag}`).toBeTruthy();
      const url = new URL(content!);
      expect(url.pathname + url.search, `${path} ${tag}`).toMatch(/(opengraph|twitter)-image\.[a-z0-9_~-]{6,}\.jpg$/);
      // النطاق في الوسم نطاق الموقع المنشور؛ الملف نفسه يُطلب من النسخة المختبَرة
      const res = await request.get(url.pathname + url.search);
      expect(res.status(), `${path} ${tag}`).toBe(200);
      expect(res.headers()["content-type"], `${path} ${tag}`).toContain("image/jpeg");
    }
  }
});
