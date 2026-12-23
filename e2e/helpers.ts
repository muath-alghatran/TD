import { expect, type BrowserContext, type Locator, type Page } from "@playwright/test";

/** روابط واتساب تُفتح في نافذة — لا نتصل بواتساب في الاختبار */
export async function stubWhatsApp(context: BrowserContext): Promise<void> {
  await context.route("https://wa.me/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<p>wa</p>" }));
}

/** يكتب كود التحقق في خانات الكود: الكتابة تنتقل بين الخانات، ومع آخر رقم يتم التأكيد تلقائياً */
export async function typeCode(scope: Page | Locator, page: Page, code = "123456"): Promise<void> {
  await scope.getByRole("textbox", { name: "الرقم الأول" }).click();
  await page.keyboard.type(code);
}

/** دخول محلي من /login: أرقام الاختبار 0500000001 إلى 0500000009 بالكود 123456 (6 خانات) */
export async function loginDemo(page: Page, name = "سعد", phone = "0500000001"): Promise<void> {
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
export async function loginInDialog(page: Page, name = "سعد", phone = "0500000001"): Promise<void> {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("الاسم").fill(name);
  await dialog.getByLabel("رقم الجوال").fill(phone);
  await dialog.getByRole("button", { name: "أرسل كود التحقق" }).click();
  await typeCode(dialog, page);
  await expect(dialog).toBeHidden();
}

/**
 * يختار سيارة بمنتقي السيارة الموحد: الماركة ثم الموديل ثم الجيل كأزرار (أو السنة للموديل بلا
 * أجيال مسجلة). الموديل بجيل واحد ينتهي عند الموديل (tail = null). بعد الاختيار تظهر شريحة
 * السيارة وزر «تغيير».
 */
export async function pickListVehicle(page: Page, brand: string, model: string, tail: string | null): Promise<void> {
  const field = page.locator(".vehicle-field");
  await field.getByRole("button", { name: brand, exact: true }).click();
  await field.getByRole("button", { name: model, exact: true }).click();
  if (tail) await field.getByRole("button", { name: tail, exact: true }).click();
  await expect(field.getByRole("button", { name: /^تغيير السيارة/ })).toBeVisible();
}

/** مجموعات الأرقام في العنصر كما تُرسم، من اليسار لليمين — لفحص اتجاه مدى السنوات */
export async function digitsLeftToRight(target: Locator): Promise<string[]> {
  return target.evaluate((el) => {
    const groups: { text: string; x: number }[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      for (const match of (node.textContent ?? "").matchAll(/\d+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        groups.push({ text: match[0], x: range.getBoundingClientRect().left });
      }
    }
    return groups.sort((a, b) => a.x - b.x).map((g) => g.text);
  });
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

/**
 * يختار بطاقة خيار (طريقة الاستلام وغيرها) بالضغط على بطاقتها كما يفعل العميل: الراديو نفسه sr-only فالضغط
 * على موضعه لا يصيب البطاقة. الاسم بنص البطاقة (يبدأ بعنوانها) فلا يلتبس بسبب خيار آخر معطّل في وصفه.
 */
export async function chooseOption(page: Page, title: string): Promise<void> {
  await page.locator(".choice-opt").filter({ has: page.locator(".choice-label", { hasText: title }) }).first().click();
}
