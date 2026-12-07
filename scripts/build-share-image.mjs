/**
 * npm run share:image — يولّد صورة المشاركة (src/app/opengraph-image.jpg ونسختها twitter-image.jpg،
 * 1200×630) ونصها البديل، من نصوص الموقع نفسها: العنوان من عنوان الرئيسية، والسطر من سطر التخصص
 * في الواجهة، والشرائح من عناوين «تخصصاتنا». فإذا تغيّر التخصص في الموقع تكفي إعادة التشغيل.
 * لا سعر في الصورة ولا ملصق إنجليزي، والخطوط خطوط الموقع كما يرسمها المتصفح.
 *
 * يحتاج خادم الموقع يعمل (npm run dev أو npm start). BASE_URL يغيّر عنوانه (الافتراضي
 * http://localhost:3000).
 */
import { copyFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));
const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const OUT = path.join(root, "src", "app", "opengraph-image.jpg");
const COPY = path.join(root, "src", "app", "twitter-image.jpg");
const ALT_FILES = ["opengraph-image.alt.txt", "twitter-image.alt.txt"].map((name) => path.join(root, "src", "app", name));
const SIZE = { width: 1200, height: 630 };
/** صفحة التركيب: تُخدَم من نفس عنوان الموقع لتُحمَّل خطوطه، ولا وجود لها في الموقع نفسه */
const STAGE_PATH = "/__share-image";
/** أي نص من هذه في الصورة يوقف التوليد: لا سعر ولا اسم المنتج القديم */
const BANNED = /ر\.\s?س|ريال|﷼|\d{3,}|مفتاحين|باقة|مجان/;

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1, colorScheme: "light", locale: "ar-SA" });
  await page.goto(BASE_URL + "/", { waitUntil: "load" });

  const site = await page.evaluate(() => ({
    title: document.title,
    name: document.querySelector(".hero")?.getAttribute("aria-label") ?? "",
    specialty: document.querySelector(".hero-sub")?.textContent?.trim() ?? "",
    chips: [...document.querySelectorAll(".spec-card-title")].map((el) => el.textContent?.trim() ?? ""),
    // أصناف الخطوط على الجذر وأوراق الأنماط: منها تعريف الخطوط ورموزها
    rootClass: document.documentElement.className,
    styles: [...document.querySelectorAll('link[rel="stylesheet"]')].map((link) => link.getAttribute("href") ?? ""),
  }));
  const heading = site.title.split(" — ")[0].trim();
  if (!heading || !site.specialty || !site.name || site.chips.length !== 3 || !site.styles.length) {
    throw new Error("نصوص الرئيسية ناقصة: " + JSON.stringify(site));
  }
  const sub = site.specialty + "، لكل السيارات";
  const written = [heading, sub, ...site.chips].join(" | ");
  if (BANNED.test(written)) throw new Error("نص ممنوع في صورة المشاركة: " + written);

  const chip =
    "border:1px solid rgba(255,255,255,.38);border-radius:10px;padding:9px 18px;font-family:var(--font-body);font-weight:600;font-size:21px;line-height:32px;color:#fff;white-space:nowrap";
  const html = `<!doctype html>
<html lang="ar" dir="rtl" class="${esc(site.rootClass)}" data-theme="light">
<head>
<meta charset="utf-8">
${site.styles.map((href) => `<link rel="stylesheet" href="${esc(href)}">`).join("\n")}
<style>html,body{margin:0;background:#1d2d3d}</style>
</head>
<body>
<div id="share" style="position:relative;width:${SIZE.width}px;height:${SIZE.height}px;overflow:hidden;background:#1d2d3d">
  <img src="/media/center-facade.jpg" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:left 42%">
  <div style="position:absolute;inset:0;background:linear-gradient(to left,rgba(29,45,61,.97) 0%,rgba(29,45,61,.95) 40%,rgba(29,45,61,.88) 50%,rgba(29,45,61,.45) 62%,rgba(29,45,61,.08) 76%,rgba(29,45,61,0) 84%)"></div>
  <div style="position:absolute;top:62px;inset-inline-start:72px;display:flex;align-items:center;gap:18px">
    <img src="/brand/td-shield.png" alt="" style="height:76px;width:auto">
    <img src="/brand/td-wordmark-light.png" alt="" style="height:22px;width:auto">
  </div>
  <div style="position:absolute;inset-inline-start:72px;top:236px;width:600px;text-align:start">
    <div style="font-family:var(--font-heading);font-weight:700;font-size:62px;line-height:80px;color:#fff;text-wrap:balance">${esc(heading)}</div>
    <div style="margin-top:14px;font-family:var(--font-body);font-size:27px;line-height:40px;color:#d3dae3">${esc(sub)}</div>
    <div style="margin-top:30px;display:flex;flex-wrap:wrap;gap:10px">
      ${site.chips.map((text) => `<span style="${chip}">${esc(text)}</span>`).join("")}
    </div>
  </div>
</div>
</body>
</html>`;

  await page.route(BASE_URL + STAGE_PATH, (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: html }));
  await page.goto(BASE_URL + STAGE_PATH, { waitUntil: "load" });
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((done) => ((img.onload = done), (img.onerror = done))))));
    await document.fonts.ready;
  });
  const check = await page.evaluate(() => ({
    broken: [...document.images].filter((img) => !img.naturalWidth).map((img) => img.getAttribute("src")),
    // الخطان المطلوبان محمّلان فعلاً، لا خط النظام البديل
    fonts: [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family.replace(/["']/g, "")),
  }));
  if (check.broken.length) throw new Error("صور لم تُحمَّل: " + check.broken.join("، "));
  if (!check.fonts.length) throw new Error("خطوط الموقع لم تُحمَّل في صفحة التركيب");

  await page.locator("#share").screenshot({ path: OUT, type: "jpeg", quality: 88 });
  copyFileSync(OUT, COPY);
  const alt = `${site.name}: ${heading}، ${site.specialty} لكل السيارات`;
  for (const file of ALT_FILES) writeFileSync(file, alt);
  console.log("صورة المشاركة:", path.relative(root, OUT), "و", path.relative(root, COPY));
  console.log("النص البديل:", alt);
  console.log("الخطوط المحمّلة:", [...new Set(check.fonts)].join("، "));
} finally {
  await browser.close();
}
