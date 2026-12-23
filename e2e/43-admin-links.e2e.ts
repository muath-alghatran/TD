import { expect, test, type Page } from "@playwright/test";
import { loginStaff } from "./admin-helpers";

/**
 * روابط العقد بين أقسام اللوحة (docs/brief-v3.0.md §5 و«الربط»): زحف من الرئيسية بالقائد يتبع كل رابط داخلي
 * (نموذج واحد لكل نمط مسار: رموز الطلبات والمعرّفات تُوحَّد) ويتحقق أن كل وجهة تفتح بعنوان h1 لا «الصفحة غير
 * متاحة»، ثم رابط البحث الشامل للمشرف «/catalog?part=<مفتاح>» يصل لصف نوع القطعة.
 */
function pattern(path: string): string {
  return path
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, ":id")
    .replace(/TD-[A-Z0-9-]+/g, ":code")
    .replace(/\/(parts|types)\/[a-z0-9_]+/g, "/$1/:key")
    .replace(/\/(catalog\/[a-z_]+)\/(?!new|history)[^/?]+/g, "/$1/:key");
}

async function internalLinks(page: Page): Promise<string[]> {
  const hrefs = await page.locator("a[href]").evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
  return hrefs.filter((h) => h.startsWith("/admin") && !h.startsWith("/admin/login") && !/\/export$/.test(h.split("?")[0]));
}

test("زحف من الرئيسية بالقائد: كل رابط داخلي في اللوحة يفتح وجهة موجودة", async ({ page }) => {
  test.setTimeout(420_000);
  await loginStaff(page, "leader");
  const seen = new Set<string>();
  const queue: string[] = ["/admin"];
  const failures: string[] = [];
  let visited = 0;
  while (queue.length > 0 && visited < 400) {
    const href = queue.shift()!;
    const key = pattern(href.split("#")[0].split("?")[0]) + (href.includes("?") ? "?" + [...new URLSearchParams(href.split("?")[1]).keys()].sort().join("&") : "");
    if (seen.has(key)) continue;
    seen.add(key);
    visited += 1;
    const res = await page.goto(href);
    const status = res?.status() ?? 0;
    const h1 = (await page.locator("main#main h1").first().textContent({ timeout: 8000 }).catch(() => null))?.trim() ?? null;
    if (status >= 400 || !h1 || /غير متاحة|غير موجودة/.test(h1)) failures.push(`${href} ← ${status} «${h1}»`);
    for (const link of await internalLinks(page)) if (!seen.has(pattern(link.split("#")[0].split("?")[0]) + (link.includes("?") ? "?" + [...new URLSearchParams(link.split("?")[1]).keys()].sort().join("&") : ""))) queue.push(link);
  }
  console.log(`LINKS visited=${visited} patterns=${seen.size}`);
  expect(failures, failures.join("\n")).toEqual([]);
  expect(visited).toBeGreaterThan(40);
  expect(queue.filter((h) => !seen.has(pattern(h.split("#")[0].split("?")[0]) + (h.includes("?") ? "?" + [...new URLSearchParams(h.split("?")[1]).keys()].sort().join("&") : ""))).length, "الزحف انتهى قبل السقف").toBe(0);
});

test("البحث الشامل للمشرف: رابط القطعة /catalog?part= يفتح صف نوع القطعة", async ({ page }) => {
  await loginStaff(page, "supervisor");
  const dialog = page.getByRole("dialog", { name: "البحث الشامل" });
  // الاختصار قبل ترطيب الصفحة يضيع: يُعاد حتى تفتح النافذة
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await dialog.getByRole("combobox").fill("دينمو");
  const option = dialog.getByRole("option", { name: /دينمو/ }).first();
  await expect(option).toBeVisible();
  await option.click();
  await page.waitForURL(/\/admin\/catalog(\/types\/alternator)?(\?|$)/);
  await expect(page).toHaveURL(/\/admin\/catalog\/types\/alternator$/);
  await expect(page.locator("main#main h1")).toBeVisible();
  // الرابط المباشر بمفتاح غير موجود لا يكسر الصفحة
  await page.goto("/admin/catalog?part=alternator");
  await expect(page).toHaveURL(/\/admin\/catalog\/types\/alternator$/);
});
