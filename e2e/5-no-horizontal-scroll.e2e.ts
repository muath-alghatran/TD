import { expect, test } from "@playwright/test";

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
  "/packages/accord-2013-2017",
  "/packages/lexus-lx-2016-2019",
  "/packages/patrol-2010-2024",
  "/certificate/sample",
  "/verify/sample",
  "/privacy",
  "/returns",
  "/warranty",
  "/admin/login",
];

// 320: أصغر عرض — الشريط العلوي بعناصره الأربعة (ومعه سهم الرجوع في الصفحات الداخلية) يبقى في صف واحد
for (const width of [320, 390, 820, 1180, 1440]) {
  test(`كل الصفحات على ${width} بلا تمرير أفقي`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    for (const path of PAGES) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBeLessThan(400);
      await page.waitForLoadState("load");
      const result = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        window.scrollTo(500, 0);
        const scrolled = window.scrollX;
        window.scrollTo(0, 0);
        // عنصر ظاهر يطلع عن عرض الشاشة ولا تقصّه حاوية
        const offenders: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>("body *")) {
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden" || cs.position === "fixed") continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0 || (r.right <= vw + 1 && r.left >= -1)) continue;
          let clipped = false;
          for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
            const s = getComputedStyle(a);
            if (["hidden", "auto", "scroll", "clip"].includes(s.overflowX)) {
              const ar = a.getBoundingClientRect();
              if (ar.right <= vw + 1 && ar.left >= -1) {
                clipped = true;
                break;
              }
            }
          }
          if (!clipped) offenders.push(`${el.tagName.toLowerCase()}.${el.className}`);
        }
        return { scrollWidth: document.documentElement.scrollWidth, vw, scrolled, offenders: offenders.slice(0, 3) };
      });
      expect(result.scrolled, `${path} scrollX`).toBe(0);
      expect(result.scrollWidth, `${path} scrollWidth`).toBeLessThanOrEqual(result.vw);
      expect(result.offenders, `${path} عناصر تطلع عن الشاشة`).toEqual([]);
    }
    await context.close();
  });
}
