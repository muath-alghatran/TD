import { expect, test, type Page } from "@playwright/test";

/** صفحات العميل واللوحة وصفحة غير موجودة */
const PAGES = [
  "/",
  "/keys",
  "/booking",
  "/parts",
  "/parts?system=chassis",
  "/parts/alternator",
  "/parts#dg-z7",
  "/symptoms",
  "/tow",
  "/garage",
  "/orders",
  "/about",
  "/support",
  "/login",
  "/packages/landcruiser-2008-2015",
  "/certificate/sample",
  "/verify/sample",
  "/privacy",
  "/returns",
  "/warranty",
  "/admin",
  "/no-such-page",
];

/** ينتظر حتى ينتهي ترطيب الصفحة ويثبت ما يتبدل بعد قراءة التخزين المحلي */
async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState("load");
  await expect(page.locator("main#main")).toHaveCount(1);
  // لوحة التحكم ترسم محتواها بعد قراءة التخزين المحلي
  await expect(page.locator("h1").first()).toBeAttached();
}

test("بنية كل صفحة: main واحد وh1 واحد، وعناوين بلا قفز، وأسماء للأزرار والروابط، وتسميات للحقول", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  for (const path of PAGES) {
    await open(page, path);
    const problems = await page.evaluate(() => {
      const out: string[] = [];
      const visible = (el: Element) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.visibility !== "hidden" && cs.display !== "none" && r.width > 0 && r.height > 0;
      };
      const nameOf = (el: Element) =>
        (
          el.getAttribute("aria-label") ||
          (el.getAttribute("aria-labelledby") ?? "")
            .split(" ")
            .map((id) => document.getElementById(id)?.textContent ?? "")
            .join(" ") ||
          el.textContent ||
          [...el.querySelectorAll<HTMLImageElement>("img[alt]")].map((img) => img.alt).join(" ") ||
          ""
        ).trim();

      for (const el of document.querySelectorAll("a[href], button, [role=button], summary")) {
        if (visible(el) && !nameOf(el)) out.push(`بلا اسم: ${el.tagName.toLowerCase()}.${el.className}`);
      }
      for (const el of document.querySelectorAll<HTMLElement>("input:not([type=hidden]), select, textarea")) {
        const labelled =
          el.getAttribute("aria-label") ||
          el.getAttribute("aria-labelledby") ||
          (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) ||
          el.closest("label");
        if (!labelled) out.push(`حقل بلا تسمية: ${el.tagName.toLowerCase()}#${el.id}`);
      }
      for (const img of document.querySelectorAll("img")) {
        if (!img.hasAttribute("alt")) out.push(`صورة بلا alt: ${img.src.slice(-40)}`);
      }
      const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter((h) => !h.closest("dialog:not([open])"));
      const h1 = headings.filter((h) => h.tagName === "H1").length;
      if (h1 !== 1) out.push(`عدد h1 = ${h1}`);
      let prev = 0;
      for (const h of headings) {
        const level = Number(h.tagName[1]);
        if (prev && level > prev + 1) out.push(`قفز في العناوين h${prev} ثم h${level}: ${h.textContent?.trim().slice(0, 30)}`);
        prev = level;
      }
      if (document.querySelectorAll("main").length !== 1) out.push(`عدد main = ${document.querySelectorAll("main").length}`);
      // علامات «+» من النظام السابق لا ترجع
      if (document.querySelector(".corner, .regmark, .blueprint")) out.push("علامة تسجيل من النظام السابق");
      return out;
    });
    expect(problems, path).toEqual([]);
  }
  await context.close();
});

test("أهداف اللمس على الجوال 44px على الأقل", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  for (const path of PAGES) {
    await open(page, path);
    const small = await page.evaluate(() => {
      const out: string[] = [];
      const selector = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [tabindex]:not([tabindex="-1"])';
      for (const el of document.querySelectorAll<HTMLElement>(selector)) {
        if (el.classList.contains("skip-link")) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none") continue;
        // الراديو مخفي بصرياً داخل label، والهدف هو الـlabel كله
        const target = el.matches("input[type=radio], input[type=checkbox]") ? (el.closest("label") ?? el) : el;
        const r = target.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        // رابط داخل سطر نص مستثنى (WCAG 2.5.8)
        const parentText = el.parentElement?.textContent?.trim().length ?? 0;
        const inline = cs.display === "inline" && parentText > (el.textContent?.trim().length ?? 0) + 8;
        if (!inline && (r.width < 43.5 || r.height < 43.5)) {
          out.push(`${el.tagName.toLowerCase()}.${el.className} «${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 24)}» ${Math.round(r.width)}×${Math.round(r.height)}`);
        }
      }
      return [...new Set(out)];
    });
    expect(small, path).toEqual([]);
  }
  await context.close();
});

test("رابط «انتقل إلى المحتوى» أول محطة للوحة المفاتيح، وحلقة التركيز ظاهرة", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const page = await context.newPage();
  await open(page, "/garage");

  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "انتقل إلى المحتوى" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest("main")))).toBe(true);

  // كل محطة Tab في الرئيسية عليها حلقة تركيز: إطار خارجي أو هالة
  await open(page, "/");
  const missing: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 70; i++) {
    await page.keyboard.press("Tab");
    await page.waitForTimeout(30);
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      // زر أدوات Next يظهر في خادم التطوير فقط
      if (el.tagName === "NEXTJS-PORTAL") return { key: "", ring: true };
      const cs = getComputedStyle(el);
      const ring = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none";
      return { key: `${el.tagName.toLowerCase()}.${el.className} ${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 20)}`, ring };
    });
    if (!stop) break;
    if (seen.has(stop.key)) continue;
    seen.add(stop.key);
    if (!stop.ring) missing.push(stop.key);
  }
  expect(seen.size).toBeGreaterThan(20);
  expect(missing).toEqual([]);
  await context.close();
});

test("حقل الملاحظات يظهر كاملاً فوق شريط الإرسال حين يأخذ التركيز", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const page = await context.newPage();
  await open(page, "/keys");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByLabel(/ملاحظات/).focus();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const field = document.activeElement?.getBoundingClientRect();
        const bar = document.querySelector(".actionbar")?.getBoundingClientRect();
        return Boolean(field && bar && field.bottom <= bar.top && field.top >= 0);
      }),
    )
    .toBe(true);
  await context.close();
});
