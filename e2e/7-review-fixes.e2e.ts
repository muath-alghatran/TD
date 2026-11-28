import { expect, test } from "@playwright/test";

test("إصلاحات المراجعة: الضمان غير محدد، وتلميح الاستلام، وعنوان واحد، وقيم أزرار السيارة، وصفحة 404", async ({ page }) => {
  // طلب قطعة: مدة الضمان تتحدد مع تأكيد السعر، وتلميح الاستلام بالمدى من البيانات بلا اسم المدينة
  await page.goto("/parts?part=alternator");
  const grade = page.locator('fieldset:has(> legend:text-is("الجودة"))');
  await expect(grade.locator(".choice-hint").first()).toHaveText("مدة الضمان تتحدد مع تأكيد السعر");
  const pickupHints = page.locator('fieldset:has(> legend:text-is("طريقة الاستلام")) .choice-hint');
  await expect(pickupHints).toHaveCount(2);
  for (const hint of await pickupHints.all()) {
    await expect(hint).toHaveText(/^نفس اليوم إذا القطعة متوفرة، أو خلال .+، ونأكدها لك في رسالة التأكيد$/);
    await expect(hint).not.toContainText("حائل");
  }

  // أزرار اختيار السيارة: لكل خيار قيمة واسم مقروء، لا «on»
  await expect(page.locator('input[type="radio"][name="vehicle"][value="list"]')).toHaveCount(1);
  await expect(page.locator('input[type="radio"][name="vehicle"][value="other"]')).toHaveCount(1);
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
