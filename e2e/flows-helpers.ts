import { expect, type Locator, type Page } from "@playwright/test";
import { typeCode } from "./helpers";

/**
 * الدخول المحلي الحقيقي لاختبارات مسارات الطلب (v3): أرقام الاختبار 0500000001 إلى 0500000009 بكود ثابت
 * 123456 (src/lib/db/local/fixtures.ts). كل اختبار يأخذ رقماً خاصاً به فلا تتداخل طلباته في القاعدة المحلية.
 */
export const LOCAL_CODE = "123456";

/** يدخل من /login ثم ينتهي في الرئيسية (next) */
export async function loginLocal(page: Page, phone = "0500000001", name = "سعد"): Promise<void> {
  await page.goto("/login?next=/");
  await page.getByLabel("الاسم").fill(name);
  await page.getByLabel("رقم الجوال").fill(phone);
  await page.getByRole("button", { name: "أرسل كود التحقق" }).click();
  await expect(page.getByRole("heading", { name: "أدخل كود التحقق" })).toBeVisible();
  await typeCode(page, page, LOCAL_CODE);
  await page.waitForURL((url) => url.pathname === "/");
}

/** يكمل الدخول من النافذة التي تفتح فوق النموذج عند «أرسل الطلب» */
export async function loginLocalInDialog(page: Page, phone = "0500000001", name = "سعد"): Promise<void> {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("الاسم").fill(name);
  await dialog.getByLabel("رقم الجوال").fill(phone);
  await dialog.getByRole("button", { name: "أرسل كود التحقق" }).click();
  await typeCode(dialog, page, LOCAL_CODE);
  await expect(dialog).toBeHidden();
}

/** نص موعد الرد الفعلي في «وصل طلبك»: «نرد قبل السبت 11:00» (يوم وساعة بتوقيت الرياض) */
export function replyDueLine(page: Page): Locator {
  return page.locator(".sent-due-when");
}

export const REPLY_DUE_PATTERN = /^نرد قبل (الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت)( \d+ \S+)? \d{2}:\d{2}$/;
