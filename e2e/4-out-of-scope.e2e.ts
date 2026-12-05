import { expect, test } from "@playwright/test";

const MESSAGE = "القطعة هذي خارج اللي نوفره حالياً.";

test("البحث عن قطعة خارج النطاق يعطي الرسالة الصحيحة", async ({ page }) => {
  await page.goto("/parts");
  const search = page.getByRole("searchbox");
  // داخل المكينة، داخل القير، البدي، والقطع الحدّية: رسالة خارج النطاق
  for (const q of ["صدام", "بساتم", "قير كامل", "كفر", "كلتش"]) {
    await search.fill(q);
    await expect(page.getByText(MESSAGE)).toBeVisible();
  }
  // داخل النطاق: الكهرباء وعضلات السيارة نتيجة لا رسالة
  for (const q of ["دينمو", "مقص أمامي"]) {
    await search.fill(q);
    await expect(page.getByText(MESSAGE)).toHaveCount(0);
    await expect(page.getByRole("button", { name: new RegExp(q) }).first()).toBeVisible();
  }
});
