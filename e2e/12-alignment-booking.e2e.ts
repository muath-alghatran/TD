import { expect, test } from "@playwright/test";
import { loginLocal, REPLY_DUE_PATTERN, replyDueLine } from "./flows-helpers";
import { pickListVehicle, stubWhatsApp } from "./helpers";

test("حجز ميزان: من بطاقة «ميزان السيارات» إلى طلب «تحت المراجعة»، والخدمات مجموعتان بلا أسعار", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await stubWhatsApp(context);
  const page = await context.newPage();
  await loginLocal(page, "0500000003");

  // الرئيسية: سطر التخصصين، والزران في أول شاشة، وبطاقة الميزان تفتح الحجز على خدمتها
  await page.goto("/");
  await expect(page.getByText("متخصصون في ميزان وكهرباء السيارات")).toBeVisible();
  const cta = page.locator(".hero-cta");
  await expect(cta.getByRole("link", { name: "احجز موعد" })).toBeInViewport();
  await expect(cta.getByRole("link", { name: "اطلب قطعة" })).toBeInViewport();
  await page.getByRole("link", { name: "احجز ميزان" }).click();
  await expect(page).toHaveURL(/\/booking\?service=alignment$/);

  // مجموعتان بعنوانين: الميزان ثم الكهرباء، وسطر السعر مرة واحدة تحت عنوان «الخدمة» لا تحت كل بطاقة. للخدمات أسعار
  // في جدول القائد فيطلب «اختر سيارتك لعرض السعر» قبل السيارة (v3: السعر يتبع جيل السيارة)
  const groups = page.locator(".svc-group");
  await expect(groups).toHaveCount(2);
  await expect(groups.nth(0).locator("legend")).toHaveText("الميزان");
  await expect(groups.nth(1).locator("legend")).toHaveText("الكهرباء");
  await expect(groups.nth(0).locator(".choice-label")).toHaveText(["ميزان أذرعة بالكمبيوتر", "فحص عضلات السيارة", "تبديل عضلات السيارة"]);
  await expect(groups.nth(1).locator(".choice-opt")).toHaveCount(7);
  await expect(page.locator(".svc-groups .svc-priceline")).toHaveText(["اختر سيارتك لعرض السعر"]);
  await expect(page.locator(".svc-groups .choice-opt").getByText("اختر سيارتك لعرض السعر")).toHaveCount(0);
  await expect(page.getByText("ر.س")).toHaveCount(0);

  // الرابط ?service= اختار «ميزان أذرعة بالكمبيوتر». البطاقات خانات اختيار: إضافة خدمة ثانية
  // لا تلغي الأولى، والضغطة الثانية تلغيها
  const alignment = groups.nth(0).getByRole("checkbox", { name: /ميزان أذرعة بالكمبيوتر/ });
  await expect(alignment).toBeChecked();
  const check = groups.nth(0).getByRole("checkbox", { name: /فحص عضلات السيارة/ });
  await groups.nth(0).locator(".choice-opt", { hasText: "فحص عضلات السيارة" }).click();
  await expect(check).toBeChecked();
  await expect(alignment).toBeChecked();
  await expect(page.locator(".svc-chip-name")).toHaveText(["ميزان أذرعة بالكمبيوتر", "فحص عضلات السيارة"]);
  await groups.nth(0).locator(".choice-opt", { hasText: "فحص عضلات السيارة" }).click();
  await expect(check).not.toBeChecked();
  await expect(page.locator(".svc-chip-name")).toHaveText(["ميزان أذرعة بالكمبيوتر"]);

  // اليوم والفترة والوقت والسيارة
  await page.locator('.cal-day:not([aria-disabled="true"])').first().click();
  await page.locator('fieldset:has(> legend:text-is("الفترة")) .choice-opt:not(.is-disabled)').first().click();
  await page.locator('fieldset:has(> legend:text-is("الوقت")) .choice-opt:not(.is-disabled)').first().click();
  await pickListVehicle(page, "تويوتا", "كامري", "2017-2024");
  await page.getByLabel(/ملاحظات/).fill("السيارة تسحب يمين");

  // الملخص: الخدمة، وبعد اختيار السيارة شغل يد الميزان بسعر القائد (150 شاملاً الضريبة) بأرقام لاتينية
  const summary = page.locator(".booking-summary");
  await expect(summary).toContainText("ميزان أذرعة بالكمبيوتر");
  await expect(page.locator(".svc-groups .svc-priceline")).toHaveText([/^شغل اليد: 150/]);
  await expect(summary).toContainText("150");
  await expect(summary.getByText("اختر سيارتك لعرض السعر")).toHaveCount(0);

  await page.getByRole("button", { name: "أرسل طلب الحجز" }).click();
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  // موعد الرد الفعلي (القرار 10) والقاعدة تحته، والحالة «تحت المراجعة»
  await expect(replyDueLine(page)).toHaveText(REPLY_DUE_PATTERN);
  await expect(page.locator(".sent-rule")).toContainText("نرد خلال 12 ساعة من إرسال طلبك");
  await expect(page.locator(".sent-meta")).toContainText("تحت المراجعة");
  await context.close();
});
