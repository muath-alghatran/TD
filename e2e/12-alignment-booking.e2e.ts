import { expect, test } from "@playwright/test";
import { loginDemo, pickListVehicle, stubWhatsApp } from "./helpers";

test("حجز ميزان: من بطاقة «ميزان السيارات» إلى طلب «تحت المراجعة»، والخدمات مجموعتان بلا أسعار", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await stubWhatsApp(context);
  const page = await context.newPage();
  await loginDemo(page);

  // الرئيسية: سطر التخصصين، والزران في أول شاشة، وبطاقة الميزان تفتح الحجز على خدمتها
  await page.goto("/");
  await expect(page.getByText("متخصصون في ميزان وكهرباء السيارات")).toBeVisible();
  const cta = page.locator(".hero-cta");
  await expect(cta.getByRole("link", { name: "احجز موعد" })).toBeInViewport();
  await expect(cta.getByRole("link", { name: "اطلب قطعة" })).toBeInViewport();
  await page.getByRole("link", { name: "احجز ميزان" }).click();
  await expect(page).toHaveURL(/\/booking\?service=alignment$/);

  // مجموعتان بعنوانين: الميزان ثم الكهرباء، وتحت كل خدمة «السعر بعد التأكيد»
  const groups = page.locator(".svc-group");
  await expect(groups).toHaveCount(2);
  await expect(groups.nth(0).locator("legend")).toHaveText("الميزان");
  await expect(groups.nth(1).locator("legend")).toHaveText("الكهرباء");
  await expect(groups.nth(0).locator(".choice-label")).toHaveText(["ميزان أذرعة بالكمبيوتر", "فحص عضلات السيارة", "تبديل عضلات السيارة"]);
  await expect(groups.nth(1).locator(".choice-opt")).toHaveCount(7);
  const prices = await page.locator(".svc-group .svc-price").allTextContents();
  expect(prices).toHaveLength(10);
  expect([...new Set(prices)]).toEqual(["السعر بعد التأكيد"]);
  await expect(page.getByText("ر.س")).toHaveCount(0);

  // الرابط ?service= اختار «ميزان أذرعة بالكمبيوتر»، وتبديله لخدمة ثانية من الميزان يعمل
  const alignment = groups.nth(0).getByRole("radio", { name: /ميزان أذرعة بالكمبيوتر/ });
  await expect(alignment).toBeChecked();
  await groups.nth(0).locator(".choice-opt", { hasText: "فحص عضلات السيارة" }).click();
  await expect(groups.nth(0).getByRole("radio", { name: /فحص عضلات السيارة/ })).toBeChecked();
  await expect(alignment).not.toBeChecked();
  await groups.nth(0).locator(".choice-opt", { hasText: "ميزان أذرعة بالكمبيوتر" }).click();

  // اليوم والفترة والوقت والسيارة
  await page.locator('.cal-day:not([aria-disabled="true"])').first().click();
  await page.locator('fieldset:has(> legend:text-is("الفترة")) .choice-opt:not(.is-disabled)').first().click();
  await page.locator('fieldset:has(> legend:text-is("الوقت")) .choice-opt:not(.is-disabled)').first().click();
  await pickListVehicle(page, "تويوتا", "toyota-camry", "2018");
  await page.getByLabel(/ملاحظات/).fill("السيارة تسحب يمين");

  // الملخص: الخدمة والسعر بنصه الموحد
  const summary = page.locator(".booking-summary");
  await expect(summary).toContainText("ميزان أذرعة بالكمبيوتر");
  await expect(summary).toContainText("السعر بعد التأكيد");

  await page.getByRole("button", { name: "أرسل طلب الحجز" }).click();
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();

  // في طلباتي: حجز الميزان «تحت المراجعة»
  await page.goto("/orders");
  const row = page.locator(".order-row").first();
  await expect(row.locator(".order-name")).toHaveText("ميزان أذرعة بالكمبيوتر");
  await expect(row.locator(".live-badge")).toHaveText("تحت المراجعة");
  await context.close();
});
