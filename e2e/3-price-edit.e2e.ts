import { expect, test } from "@playwright/test";

test("تعديل سعر عرض تصفية من اللوحة يظهر في صفحة العرض، ومتجر المفاتيح يبقى بلا أسعار", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const shop = await context.newPage();
  await shop.goto("/packages/accord-2013-2017");
  const price = shop.locator(".grade-price");
  await expect(price).toContainText("السعر بعد التأكيد");

  const admin = await context.newPage();
  await admin.goto("/admin");
  await admin.getByText("المدير", { exact: true }).click();
  await admin.getByRole("button", { name: "الأسعار" }).click();
  // لوحة الأسعار: عروض التصفية فقط — لا صف لأطقم المفاتيح (سعرها بعد التأكيد)
  await expect(admin.locator(".prices")).not.toContainText("مفاتيح");
  const row = admin.locator(".price-row", { hasText: "تصفية كهرباء أكورد 2013-2017، وكالة" });
  await row.getByRole("textbox").fill("650");
  await row.getByRole("button", { name: "حفظ" }).click();

  // النافذة الثانية تتحدث فوراً، وبعد إعادة التحميل يبقى السعر الجديد
  await expect(price).toContainText("650 ر.س");
  await shop.reload();
  await expect(shop.locator(".grade-price")).toContainText("650 ر.س");

  await row.getByRole("button", { name: "رجوع للأساسي" }).click();
  await expect(shop.locator(".grade-price")).toContainText("السعر بعد التأكيد");

  // متجر المفاتيح: «السعر بعد التأكيد» في كل بطاقة، ولا مبلغ
  await shop.goto("/keys");
  await expect(shop.locator(".kset-static .kset-price")).toHaveText(["السعر بعد التأكيد", "السعر بعد التأكيد"]);
  await expect(shop.getByText("ر.س")).toHaveCount(0);
  await context.close();
});
