import { expect, test } from "@playwright/test";

test("إصلاحات المراجعة: الضمان غير محدد، وتلميح الاستلام، وعنوان واحد، وأزرار السيارة بأسمائها، وصفحة 404", async ({ page }) => {
  // الرابط الأقدم ‎?part=‎ يفتح صفحة القطعة
  await page.goto("/parts?part=alternator");
  await expect(page).toHaveURL(/\/parts\/alternator$/);
  await expect(page.getByRole("heading", { level: 1, name: "دينمو" })).toBeVisible();

  // الجودتان جنب بعض، وفي كل واحدة ثلاثة أسطر: السعر، والضمان (مدته تتحدد مع تأكيد السعر)، والتوفر
  const grade = page.locator('fieldset:has(> legend:text-is("الجودة"))');
  const options = grade.locator(".choice-opt");
  await expect(options.locator(".choice-label")).toHaveText(["وكالة", "درجة أولى"]);
  for (const option of await options.all()) {
    await expect(option.locator(".grade-k")).toHaveText(["السعر", "الضمان", "التوفر"]);
    await expect(option.locator(".grade-v").nth(0)).toHaveText("السعر بعد التأكيد");
    await expect(option.locator(".grade-v").nth(1)).toHaveText("مدة الضمان تتحدد مع تأكيد السعر");
  }
  const [first, second] = await Promise.all([options.nth(0).boundingBox(), options.nth(1).boundingBox()]);
  expect(Math.abs((first?.y ?? 0) - (second?.y ?? 100))).toBeLessThan(2);
  await expect(page.getByText("ر.س")).toHaveCount(0);

  // تلميح الاستلام بالمدى من البيانات بلا اسم المدينة
  const pickupHints = page.locator('fieldset:has(> legend:text-is("طريقة الاستلام")) .choice-hint');
  await expect(pickupHints).toHaveCount(2);
  for (const hint of await pickupHints.all()) {
    await expect(hint).toHaveText(/^نفس اليوم إذا القطعة متوفرة، أو خلال .+، ونأكدها لك في رسالة التأكيد$/);
    await expect(hint).not.toContainText("حائل");
  }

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
