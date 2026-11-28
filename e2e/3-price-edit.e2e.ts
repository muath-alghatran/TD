import { expect, test } from "@playwright/test";

test("تعديل سعر الباقة من اللوحة يظهر في /keys", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const shop = await context.newPage();
  await shop.goto("/keys");
  const price = shop.locator(".keys-pkg-name");
  await expect(price).toContainText("700 ر.س");

  const admin = await context.newPage();
  await admin.goto("/admin");
  await admin.getByText("المدير", { exact: true }).click();
  await admin.getByRole("button", { name: "الأسعار" }).click();
  await admin.getByLabel("مفتاحين مع البرمجة").fill("650");
  await admin.getByRole("button", { name: "حفظ" }).first().click();

  // النافذة الثانية تتحدث فوراً، وبعد إعادة التحميل يبقى السعر الجديد
  await expect(price).toContainText("650 ر.س");
  await shop.reload();
  await expect(shop.locator(".keys-pkg-name")).toContainText("650 ر.س");

  await admin.getByRole("button", { name: "رجوع للأساسي" }).click();
  await expect(shop.locator(".keys-pkg-name")).toContainText("700 ر.س");
  await context.close();
});
