import { expect, test, type Page } from "@playwright/test";
import { loginStaff } from "./admin-helpers";
import { loginLocal } from "./flows-helpers";
import { pickListVehicle, stubWhatsApp } from "./helpers";

/**
 * «اليوم» والبحث الشامل (docs/brief-v3.0.md §5.1 و§5.2 ومعيار «الربط» في §8): حجز بخدمتين و«أخرى» من
 * جوال عميل الاختبار يظهر في «اليوم» على آيباد المشرف خلال ثوانٍ بلا إعادة تحميل، وعدّاد «جديد اليوم»
 * يزيد، والطلب في طابور وعد 12 ساعة بعدّاده، وفي مواعيد الأسبوع بمجموعتيه، وCtrl+K برمز الطلب يفتح الطلب.
 * موظف الاختبار المحلي «supervisor» (src/lib/db/local/fixtures.ts)، والعميل 0500000008 بكود 123456.
 * المسارات بالبادئة /admin (السطح both محلياً).
 */

async function counter(page: Page, label: string): Promise<number> {
  const card = page.locator(".adm-kpi", { hasText: label }).first();
  await expect(card).toBeVisible();
  const text = (await card.locator(".adm-kpi-value").innerText()).replace(/[^\d]/g, "");
  return Number(text || 0);
}

test("الربط: حجز بخدمتين و«أخرى» من الجوال يظهر في «اليوم» على الآيباد خلال ثوانٍ", async ({ browser }) => {
  const adminContext = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const admin = await adminContext.newPage();
  await loginStaff(admin, "supervisor");
  await expect(admin.locator("main#main h1")).toHaveText("اليوم");
  const before = await counter(admin, "جديد اليوم");

  // العميل على الجوال
  const customerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await stubWhatsApp(customerContext);
  const phone = await customerContext.newPage();
  await loginLocal(phone, "0500000008", "عميل الربط");
  await phone.goto("/booking");
  await phone.locator(".choice-opt", { hasText: "ميزان أذرعة بالكمبيوتر" }).click();
  await phone.locator(".choice-opt", { hasText: "بطارية" }).click();
  await phone.locator(".choice-opt", { hasText: "أخرى" }).click();
  await phone.getByLabel("اكتب المشكلة").fill("صوت طقطقة من الأمام عند المطبات");
  await phone.locator('.cal-day:not([aria-disabled="true"])').first().click();
  await phone.locator('fieldset:has(> legend:text-is("الفترة")) .choice-opt:not(.is-disabled)').first().click();
  await phone.locator('fieldset:has(> legend:text-is("الوقت")) .choice-opt:not(.is-disabled)').first().click();
  await pickListVehicle(phone, "تويوتا", "كامري", "2017-2024");
  await phone.getByRole("button", { name: "أرسل طلب الحجز" }).click();
  await expect(phone.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  const code = (await phone.locator("main").innerText()).match(/TD-\d+/)?.[0];
  expect(code, "رمز الطلب يظهر للعميل بعد الإرسال").toBeTruthy();

  // «اليوم» على الآيباد يتحدث وحده (Realtime، واستطلاع قصير محلياً) بلا إعادة تحميل
  await expect(admin.locator("#today-queue").getByRole("link", { name: new RegExp(code as string) })).toBeVisible({ timeout: 20_000 });
  expect(await counter(admin, "جديد اليوم")).toBeGreaterThanOrEqual(before + 1);
  const row = admin.locator("#today-queue .adm-today-row", { hasText: code as string });
  await expect(row.locator(".adm-cd")).toBeVisible();

  // البحث الشامل برمز الطلب (Ctrl+K) يفتح الطلب
  await admin.keyboard.press("Control+k");
  const palette = admin.getByRole("dialog", { name: "البحث الشامل" });
  await expect(palette).toBeVisible();
  await palette.getByRole("combobox").fill(code as string);
  await expect(palette.getByRole("option", { name: new RegExp(code as string) })).toBeVisible();
  await admin.keyboard.press("Enter");
  await expect(admin).toHaveURL(new RegExp(`/admin/orders/${code}$`));

  // الموعد المقترح في المواعيد (أسبوع) بخدماته الثلاث ومجموعتيه
  await admin.goto("/admin/appointments?view=week");
  await expect(admin.locator("main#main h1")).toHaveText("المواعيد");
  const slot = admin.locator(".adm-appt-slot", { hasText: code as string });
  await expect(slot.first()).toContainText("موعد مقترح");
  await expect(slot.first()).toContainText("ميزان أذرعة بالكمبيوتر + بطارية + أخرى");

  await adminContext.close();
  await customerContext.close();
});

test("اليوم: العدادات روابط لعروض الطلبات، وإغلاق الكاش للمشرف، وتلاحظ الجوال بلا تمرير أفقي", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await loginStaff(page, "supervisor");
  const cards = page.locator(".adm-kpi");
  await expect(cards).toHaveCount(8);
  await expect(page.locator('a.adm-kpi[href$="/orders?view=awaiting_approval"]')).toBeVisible();
  await expect(page.locator('a.adm-kpi[href$="/orders?view=with_carrier"]')).toBeVisible();
  await expect(page.getByRole("link", { name: "أغلق كاش اليوم" })).toHaveAttribute("href", /\/admin\/cash$/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await context.close();
});

test("مشرف بلا الكتالوج: المواعيد تفتح بمجموعاتها، والبحث عن قطعة لا يعرض له نتائج القطع", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const page = await context.newPage();
  await loginStaff(page, "supervisor2");
  await page.goto("/admin/appointments");
  await expect(page.locator("main#main h1")).toHaveText("المواعيد");
  await expect(page.getByRole("group", { name: "مجموعة الخدمة" })).toBeVisible();
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "البحث الشامل" });
  await palette.getByRole("combobox").fill("دينمو");
  await expect(palette.getByText("القطع", { exact: true })).toHaveCount(0);
  await context.close();
});
