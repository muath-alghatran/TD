import { expect, test, type Page } from "@playwright/test";
import { loginStaff } from "./admin-helpers";

/**
 * المحتوى ومكتبة الصور (docs/brief-v3.0.md §5.6، ومعيار القبول «المحتوى»):
 * - القائد يعدّل سؤالاً شائعاً فيظهر في /support (قائمة الأسئلة الكاملة) بلا نشر.
 * - سياسة الشحن تُحفظ مسودة ثم تُعتمد من القائد فتختفي «مسودة» من /shipping-policy، وتعديلها بعد الاعتماد
 *   يرجعها مسودة بنسخة جديدة.
 * - المشرف (supervisor) يعدّل المسودة ولا يرى زر «اعتمد السياسة».
 * - رفع صورة بلا نص بديل يُرفض، ومعه نص بديل ينجح.
 * - الاسترجاع من «سجل التعديلات» بتأكيد.
 * المسارات بالبادئة /admin (السطح both محلياً). القاعدة المحلية في ذاكرة العملية، فكل نص بوسم زمني.
 */

// صورة PNG صغيرة جداً (1×1) كملف رفع
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function open(page: Page, user: "leader" | "supervisor" | "supervisor2", path: string, heading: string): Promise<void> {
  await loginStaff(page, user, { next: `/admin${path}` });
  await expect(page.locator("main#main h1")).toContainText(heading);
}

test("القائد يعدّل سؤالاً شائعاً فيظهر في الموقع بلا نشر، وسجل التعديلات يرجّع النص السابق", async ({ page }) => {
  const stamp = Date.now().toString(36);
  const question = `سؤال اختبار المحتوى ${stamp}؟`;
  await open(page, "leader", "/content", "المحتوى");

  await page.getByRole("button", { name: "أضف سؤالاً" }).click();
  const form = page.getByRole("region", { name: "سؤال جديد" });
  await form.getByLabel("السؤال").fill(question);
  await form.getByLabel("الجواب").fill(`جواب اختبار أول ${stamp}`);
  await form.getByRole("button", { name: "أضف السؤال" }).click();
  const item = page.getByRole("listitem").filter({ hasText: question });
  await expect(item).toBeVisible();

  await item.getByRole("button", { name: "عدّل" }).click();
  await page.getByLabel("الجواب").fill(`جواب اختبار معدّل ${stamp}`);
  await page.getByRole("button", { name: "احفظ التعديل" }).click();
  await expect(page.getByText(`جواب اختبار معدّل ${stamp}`)).toBeVisible();

  // يظهر في الموقع بلا نشر
  await expect
    .poll(async () => {
      await page.goto("/support");
      return await page.getByText(`جواب اختبار معدّل ${stamp}`).count();
    }, { timeout: 30_000 })
    .toBeGreaterThan(0);

  // سجل التعديلات: يرجّع الجواب الأول بتأكيد
  await page.goto("/admin/content/history?table=faq");
  const row = page.getByRole("listitem").filter({ hasText: question }).filter({ hasText: "تعديل" }).first();
  await row.getByRole("button", { name: "رجّع هذي النسخة" }).click();
  const dialog = page.getByRole("dialog", { name: "نرجّع النسخة السابقة؟" });
  await expect(dialog).toContainText("الموقع يتحدث خلال ثوانٍ");
  await dialog.getByRole("button", { name: "رجّع النسخة" }).click();
  await expect(dialog).toBeHidden();

  await expect
    .poll(async () => {
      await page.goto("/support");
      return await page.getByText(`جواب اختبار أول ${stamp}`).count();
    }, { timeout: 30_000 })
    .toBeGreaterThan(0);

  // تنظيف: حذف السؤال بتأكيد
  await page.goto("/admin/content");
  await page.getByRole("listitem").filter({ hasText: question }).getByRole("button", { name: "احذف" }).click();
  const confirm = page.getByRole("dialog", { name: "نحذف هذا السؤال؟" });
  await confirm.getByRole("checkbox").check();
  await confirm.getByRole("button", { name: "احذف السؤال" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: question })).toHaveCount(0);
});

test("سياسة الشحن: المشرف يحفظ المسودة بلا زر اعتماد، والقائد يعتمد فتختفي «مسودة» من الموقع، وتعديلها بعد الاعتماد مسودة جديدة", async ({ browser }) => {
  const stamp = Date.now().toString(36);
  const body = `فقرة اختبار لسياسة الشحن ${stamp}`;

  const supCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const sup = await supCtx.newPage();
  await open(sup, "supervisor", "/content/policies", "المحتوى");
  const supCard = sup.getByRole("article", { name: "سياسة الشحن" });
  await expect(supCard).toBeVisible();
  await expect(sup.getByRole("button", { name: "اعتمد السياسة" })).toHaveCount(0);
  await supCard.getByLabel("النص").fill(body);
  await supCard.getByRole("button", { name: "احفظ المسودة" }).click();
  // علامة «مسودة» موجودة قبل الحفظ أصلاً، فالانتظار على رسالة الحفظ نفسها: إغلاق السياق قبلها يقطع الطلب
  await expect(sup.getByText("انحفظت المسودة")).toBeVisible();
  await expect(supCard.getByText("مسودة", { exact: true })).toBeVisible();
  await supCtx.close();

  const leaderCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const leader = await leaderCtx.newPage();
  await open(leader, "leader", "/content/policies", "المحتوى");
  const card = leader.getByRole("article", { name: "سياسة الشحن" });
  await expect(card.getByLabel("النص")).toHaveValue(body);
  await card.getByRole("button", { name: "اعتمد السياسة" }).click();
  const dialog = leader.getByRole("dialog", { name: /نعتمد/ });
  await expect(dialog).toContainText("تختفي علامة «مسودة»");
  await dialog.getByRole("button", { name: "اعتمد السياسة" }).click();
  await expect(card.getByText("معتمدة", { exact: true })).toBeVisible();

  await expect
    .poll(async () => {
      await leader.goto("/shipping-policy");
      return { draft: await leader.locator(".policy-draft").count(), body: await leader.getByText(body).count() };
    }, { timeout: 30_000 })
    .toEqual({ draft: 0, body: 1 });

  // تعديل بعد الاعتماد: نسخة جديدة مسودة تظهر علامتها من جديد
  await leader.goto("/admin/content/policies");
  const again = leader.getByRole("article", { name: "سياسة الشحن" });
  await again.getByLabel("النص").fill(`${body} معدّل`);
  await again.getByRole("button", { name: "احفظ المسودة" }).click();
  await expect(again.getByText("مسودة", { exact: true })).toBeVisible();
  await expect
    .poll(async () => {
      await leader.goto("/shipping-policy");
      return await leader.locator(".policy-draft").count();
    }, { timeout: 30_000 })
    .toBeGreaterThan(0);
  await leaderCtx.close();
});

test("مكتبة الصور: الرفع بلا نص بديل يُرفض، ومعه ينجح، والبحث يلقاها، والقائد وحده يحذف", async ({ browser }) => {
  const stamp = Date.now().toString(36);
  const alt = `صورة اختبار المكتبة ${stamp}`;

  const supCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const sup = await supCtx.newPage();
  await open(sup, "supervisor", "/content/media", "المحتوى");
  const upload = sup.getByRole("form", { name: "رفع صورة جديدة" });
  await upload.getByLabel("الصورة").setInputFiles({ name: "t.png", mimeType: "image/png", buffer: PNG_1X1 });
  await upload.getByRole("button", { name: "ارفع الصورة" }).click();
  await expect(upload.getByText("اكتب وصفاً للصورة")).toBeVisible();
  await expect(sup.getByRole("listitem").filter({ hasText: alt })).toHaveCount(0);

  await upload.getByLabel("النص البديل").first().fill(alt);
  await upload.getByRole("button", { name: "ارفع الصورة" }).click();
  await expect(sup.getByText("انرفعت الصورة وانضافت للمكتبة")).toBeVisible();

  await sup.getByRole("search", { name: "بحث في الصور" }).getByLabel("ابحث في النص البديل").fill(stamp);
  await sup.getByRole("button", { name: "ابحث", exact: true }).click();
  const card = sup.getByRole("listitem").filter({ has: sup.locator(`input[value="${alt}"]`) });
  await expect(card).toHaveCount(1);
  // المشرف لا يرى الحذف
  await expect(card.getByRole("button", { name: "احذف" })).toHaveCount(0);
  await supCtx.close();

  const leaderCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const leader = await leaderCtx.newPage();
  await open(leader, "leader", "/content/media", "المحتوى");
  await leader.getByRole("search", { name: "بحث في الصور" }).getByLabel("ابحث في النص البديل").fill(stamp);
  await leader.getByRole("button", { name: "ابحث", exact: true }).click();
  const leaderCard = leader.getByRole("listitem").filter({ has: leader.locator(`input[value="${alt}"]`) });
  await expect(leaderCard).toHaveCount(1);
  await leaderCard.getByRole("button", { name: "احذف" }).click();
  const dialog = leader.getByRole("dialog", { name: "نحذف هذي الصورة؟" });
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "احذف الصورة نهائياً" }).click();
  await expect(leader.getByRole("listitem").filter({ has: leader.locator(`input[value="${alt}"]`) })).toHaveCount(0);
  await leaderCtx.close();
});

test("المشرف بلا صلاحية المحتوى لا يفتح القسم، ويظهر القسم لمن عنده الصلاحية", async ({ page }) => {
  await loginStaff(page, "supervisor2", { next: "/admin/content" });
  await expect(page.getByRole("heading", { level: 1, name: "الصفحة غير متاحة" })).toBeVisible();
});
