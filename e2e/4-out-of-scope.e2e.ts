import { expect, test } from "@playwright/test";

const MESSAGE = "تخصصنا كهرباء السيارات والمفاتيح، والقطعة هذي ما نوفرها حالياً.";

test("البحث عن قطعة خارج النطاق يعطي الرسالة الصحيحة", async ({ page }) => {
  await page.goto("/parts");
  const search = page.getByRole("searchbox");
  for (const q of ["صدام", "بساتم", "مقصات", "مساعدات", "كفر"]) {
    await search.fill(q);
    await expect(page.getByText(MESSAGE)).toBeVisible();
  }
  // داخل التخصص: نتيجة لا رسالة
  await search.fill("دينمو");
  await expect(page.getByText(MESSAGE)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /دينمو/ }).first()).toBeVisible();
});
