import { expect, test } from "@playwright/test";

test("إصلاحات المراجعة: الضمان غير محدد، وتلميح الاستلام، وعنوان واحد، وأزرار السيارة بأسمائها، وصفحة 404", async ({ page }) => {
  // الرابط الأقدم ‎?part=‎ يفتح صفحة القطعة
  await page.goto("/parts?part=alternator");
  await expect(page).toHaveURL(/\/parts\/alternator$/);
  await expect(page.getByRole("heading", { level: 1, name: "دينمو" })).toBeVisible();

  // الجودتان جنب بعض، وفي كل واحدة ثلاثة أسطر: السعر (أو «السعر بعد التأكيد» إن لم يحدده القائد)، والضمان، والتوفر
  const grade = page.locator('fieldset:has(> legend:text-is("الجودة"))');
  const options = grade.locator(".choice-opt");
  await expect(options.locator(".choice-label")).toHaveText(["وكالة", "درجة أولى"]);
  for (const option of await options.all()) {
    await expect(option.locator(".grade-k")).toHaveText(["السعر", "الضمان", "التوفر"]);
    await expect(option.locator(".grade-v").nth(0)).toHaveText(/^(السعر بعد التأكيد|اختر سيارتك.*|[\d,.]+ ر\.س.*)$/);
    await expect(option.locator(".grade-v").nth(1)).not.toHaveText("");
  }
  const [first, second] = await Promise.all([options.nth(0).boundingBox(), options.nth(1).boundingBox()]);
  expect(Math.abs((first?.y ?? 0) - (second?.y ?? 100))).toBeLessThan(2);

  // سطر الوعد بمدى من محرك الوعد بلا اسم المدينة، وطريقة الاستلام تُختار في إتمام الطلب لا هنا
  await expect(page.locator(".part-promise")).toContainText("ونفس اليوم إذا كانت في مخزون حائل");
  await expect(page.locator('fieldset:has(> legend:text-is("طريقة الاستلام"))')).toHaveCount(0);

  // منتقي السيارة أزرار بأسمائها وحالتها (لا قوائم منسدلة للسيارة)، ولا راديو بقيمة «on»
  const field = page.locator(".vehicle-field");
  await expect(field.getByRole("button", { name: "تويوتا", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(field.locator("select")).toHaveCount(0);
  await expect(page.locator('input[type="radio"][value="on"]')).toHaveCount(0);

  // سياسة الضمان: السطر نفسه مكان المدد، وعنوان h1 واحد في صفحات السياسات
  for (const path of ["/warranty", "/privacy", "/returns"]) {
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
  }
  await page.goto("/warranty");
  await expect(page.getByText("مدة الضمان تتحدد مع تأكيد السعر")).toBeVisible();
  await expect(page.getByText(/\d+ أشهر|[٠-٩]+ أشهر/)).toHaveCount(0);

  // صفحة غير موجودة: عنوان خاص
  await page.goto("/no-such-page");
  await expect(page).toHaveTitle("الصفحة غير موجودة — ترست درايف");
  await expect(page.getByRole("heading", { level: 1, name: "هذه الصفحة غير موجودة" })).toBeVisible();
});
