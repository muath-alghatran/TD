import { expect, test } from "@playwright/test";
import { LOCAL_CODE } from "./flows-helpers";

// أرقام الاختبار المحلية 0500000001..0500000009 بالكود 123456 (6 خانات). هذا الاختبار رقمه 0500000009.
const PHONE = "0500000009";

test("خانات كود التحقق: كتابة ورجوع وكود خطأ وتغيير الرقم ولصق الكود كاملاً", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("الاسم").fill("سعد");
  await page.getByLabel("رقم الجوال").fill(PHONE);
  await page.getByRole("button", { name: "أرسل كود التحقق" }).click();

  await expect(page.getByRole("heading", { name: "أدخل كود التحقق" })).toBeVisible();
  await expect(page.getByText(/إعادة الإرسال بعد/)).toBeVisible();
  const cells = page.getByRole("group", { name: /كود التحقق/ }).getByRole("textbox");
  await expect(cells).toHaveCount(6);
  await expect(cells.nth(0)).toBeFocused();

  // الكتابة تنتقل للخانة التالية
  await page.keyboard.type("12");
  await expect(cells.nth(0)).toHaveValue("1");
  await expect(cells.nth(1)).toHaveValue("2");
  await expect(cells.nth(2)).toBeFocused();

  // Backspace في خانة فاضية يرجع للسابقة ويفرّغها
  await page.keyboard.press("Backspace");
  await expect(cells.nth(1)).toBeFocused();
  await expect(cells.nth(1)).toHaveValue("");

  // الكود الخطأ: الرسالة الحالية، وتفريغ الخانات، والتركيز على الأولى
  await page.keyboard.type("99999");
  await expect(page.locator(".form-error")).toHaveText("الكود غير صحيح. اكتبه مرة ثانية.");
  await expect(cells.nth(0)).toHaveValue("");
  await expect(cells.nth(5)).toHaveValue("");
  await expect(cells.nth(0)).toBeFocused();

  // «تغيير الرقم» يرجع للخطوة الأولى والرقم معبأ
  await page.getByRole("button", { name: "تغيير الرقم" }).click();
  await expect(page.getByLabel("رقم الجوال")).toHaveValue(PHONE);
  await page.getByRole("button", { name: "أرسل كود التحقق" }).click();

  // لصق الكود كاملاً في أي خانة يتوزع، والتأكيد تلقائي مع آخر رقم
  await cells.nth(2).fill(LOCAL_CODE);
  await page.waitForURL((url) => url.pathname !== "/login");
});

test("رقم غير مدرج في التطوير المحلي: رسالة أرقام الاختبار بلا إرسال كود", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("الاسم").fill("سعد");
  await page.getByLabel("رقم الجوال").fill("0551234567");
  await page.getByRole("button", { name: "أرسل كود التحقق" }).click();
  await expect(page.locator(".form-error")).toContainText("في التطوير المحلي ادخل بأحد أرقام الاختبار");
  await expect(page.getByRole("heading", { name: "أدخل كود التحقق" })).toHaveCount(0);
});
