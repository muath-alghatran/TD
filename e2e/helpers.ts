import { expect, type BrowserContext, type Locator, type Page } from "@playwright/test";

/** روابط واتساب تُفتح في نافذة — لا نتصل بواتساب في الاختبار */
export async function stubWhatsApp(context: BrowserContext): Promise<void> {
  await context.route("https://wa.me/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<p>wa</p>" }));
}

/** يكتب كود التحقق في خانات الكود: الكتابة تنتقل بين الخانات، ومع آخر رقم يتم التأكيد تلقائياً */
export async function typeCode(scope: Page | Locator, page: Page, code = "0000"): Promise<void> {
  await scope.getByRole("textbox", { name: "الرقم الأول" }).click();
  await page.keyboard.type(code);
}

/** دخول تجريبي من /login بالكود 0000 */
export async function loginDemo(page: Page, name = "سعد", phone = "0551234567"): Promise<void> {
  await page.goto("/login?next=/orders");
  await page.getByLabel("الاسم").fill(name);
  await page.getByLabel("رقم الجوال").fill(phone);
  await page.getByRole("button", { name: "أرسل كود التحقق" }).click();
  await expect(page.getByText("أرسلنا لك كود التحقق على واتساب")).toBeVisible();
  await typeCode(page, page);
  // بالمسار لا بالنمط: رابط الدخول نفسه ينتهي بـ next=/orders فيطابق "**/orders" قبل حفظ الدخول
  await page.waitForURL((url) => url.pathname === "/orders");
}

/** يكمل الدخول من النافذة التي تفتح فوق النموذج عند «أرسل الطلب» */
export async function loginInDialog(page: Page, name = "سعد", phone = "0551234567"): Promise<void> {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("الاسم").fill(name);
  await dialog.getByLabel("رقم الجوال").fill(phone);
  await dialog.getByRole("button", { name: "أرسل كود التحقق" }).click();
  await typeCode(dialog, page);
  await expect(dialog).toBeHidden();
}

/** يختار سيارة من القائمة: الماركة والموديل والسنة */
export async function pickListVehicle(page: Page, brand: string, slug: string, year: string): Promise<void> {
  await page.getByLabel("الماركة", { exact: true }).selectOption(brand);
  await page.getByLabel("الموديل", { exact: true }).selectOption(slug);
  await page.getByLabel("السنة", { exact: true }).selectOption(year);
}

/** في اللوحة: يفتح طلباً بنوعه من الجدول (الكمبيوتر) */
export async function openAdminRequest(admin: Page, kindLabel: string): Promise<void> {
  await admin.locator(".adm-table").getByRole("button", { name: new RegExp(kindLabel) }).first().click();
  await expect(admin.locator(".adm-panel")).toBeVisible();
}

/** «إرسال على واتساب» يفتح نافذة wa.me — نغلقها ونرجع للوحة */
export async function sendOnWhatsApp(admin: Page): Promise<string> {
  const [popup] = await Promise.all([admin.waitForEvent("popup"), admin.getByRole("link", { name: "إرسال على واتساب" }).click()]);
  const url = popup.url();
  await popup.close();
  return url;
}
