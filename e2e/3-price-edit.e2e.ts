import { expect, test } from "@playwright/test";

/**
 * أسعار عروض التصفية وأطقم المفاتيح تُقرأ من جدول الأسعار في القاعدة (v3): مبلغ شامل الضريبة ما دام
 * التسجيل مفعّلاً، أو «السعر بعد التأكيد» إن لم يضعه القائد. تعديلها من اللوحة تغطيه اختبارات اللوحة.
 */
const PRICE = /ر\.س|السعر بعد التأكيد/;

test("سعر كل جودة في عرض التصفية ومتجر المفاتيح مبلغ أو «السعر بعد التأكيد»، ولا سعر بلا نص", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/packages/accord-2013-2017");
  const price = page.locator(".grade-price");
  await expect(price).toBeVisible();
  await expect(price).toContainText(PRICE);

  // الجودة الأخرى: السعر يتبدل مع المفتاح بنفس الصيغة
  const grades = page.locator('fieldset:has(> legend:text-is("الجودة")) .choice-opt');
  await expect(grades).toHaveCount(2);
  await grades.nth(1).click();
  await expect(price).toContainText(PRICE);

  // متجر المفاتيح: كل بطاقة عامة بمبلغ أو «السعر بعد التأكيد»
  await page.goto("/keys");
  const prices = page.locator(".kset-static .kset-price");
  await expect(prices).toHaveCount(2);
  for (const p of await prices.all()) await expect(p).toHaveText(PRICE);
});
