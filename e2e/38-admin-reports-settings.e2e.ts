import { expect, test, type Page } from "@playwright/test";
import { loginStaff, expectUnavailable } from "./admin-helpers";
import { loginLocal } from "./flows-helpers";
import { seedAvailable, seedOrder } from "./orders-helpers";

/**
 * التقارير والإعدادات (docs/brief-v3.0.md §5.10 و§5.11، ومعيارا القبول «المحتوى» (الدوام) و«الضريبة»):
 * 1. القائد يغيّر دوام المركز فيظهر في الموقع بعد التحديث بلا نشر، ثم يرجّعه.
 * 2. نسبة العربون الفارغة تخفي خيار العربون عند الاعتماد، وبنسبة يظهر، ثم يفرّغها.
 * 3. المشرف لا يفتح الإعدادات (404) ولا يرى رابطها، ويفتح التقارير.
 * 4. تصدير CSV لتقرير الطلبات: UTF-8 بعلامة BOM وترويسة عربية.
 * 5. الإعداد الضريبي يرفض «مسجّل» بلا رقم ضريبي صالح بنص عربي.
 *
 * البيانات من القاعدة المحلية (src/lib/db/local/fixtures.ts): العملاء 0500000001 إلى 0500000009 بالكود 123456.
 * المسارات بالبادئة /admin (السطح both محلياً).
 */

async function saveGroup(page: Page, title: string, saveLabel: string): Promise<void> {
  await page.getByRole("region", { name: title }).getByRole("button", { name: saveLabel }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: saveLabel }).click();
  await expect(page.getByText(new RegExp(`انحفظ: ${title}`))).toBeVisible();
}

test.describe("الإعدادات للقائد", () => {
  test.describe.configure({ mode: "serial" });

  test("تغيير الدوام يظهر في الموقع بعد التحديث، ثم يرجع", async ({ page, browser }) => {
    await loginStaff(page, "leader", { next: "/admin/settings" });
    await expect(page.locator("main#main h1")).toContainText("الإعدادات");
    const hours = page.getByRole("region", { name: "الدوام والعطل" });
    const from = hours.getByLabel("من", { exact: true }).first();
    await expect(from).toHaveValue("09:00");
    await from.fill("08:30");
    await saveGroup(page, "الدوام والعطل", "احفظ الدوام والعطل");

    const visitor = await browser.newContext({ viewport: { width: 1180, height: 820 } });
    const site = await visitor.newPage();
    await expect(async () => {
      await site.goto("/");
      await expect(site.locator(".visit-hours")).toContainText("8:30");
    }).toPass({ timeout: 20_000 });

    await page.reload();
    await hours.getByLabel("من", { exact: true }).first().fill("09:00");
    await saveGroup(page, "الدوام والعطل", "احفظ الدوام والعطل");
    await expect(async () => {
      await site.goto("/");
      await expect(site.locator(".visit-hours")).not.toContainText("8:30");
    }).toPass({ timeout: 20_000 });
    await visitor.close();
  });

  test("الحقل الخاطئ يُرفض قبل الحفظ بنص عربي تحته", async ({ page }) => {
    await loginStaff(page, "leader", { next: "/admin/settings?tab=booking" });
    const card = page.getByRole("region", { name: "سعة المواعيد والمهل" });
    await card.getByLabel("مهلة الرد (ساعات)").fill("0");
    await card.getByRole("button", { name: "احفظ السعة والمهل" }).click();
    await expect(card.getByText("مهلة الرد من 1 إلى 72 ساعة").first()).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("الضريبة: «مسجّل» بلا رقم ضريبي يُرفض", async ({ page }) => {
    await loginStaff(page, "leader", { next: "/admin/settings?tab=tax" });
    const card = page.getByRole("region", { name: "التسجيل الضريبي ونوع الفاتورة" });
    await card.getByLabel("وضع التسجيل").selectOption("registered");
    await card.getByRole("button", { name: "احفظ الإعداد الضريبي" }).click();
    await expect(card.getByText("المنشأة «مسجّلة»: اكتب الرقم الضريبي").first()).toBeVisible();
    await expect(card).toContainText("فاتورة مبيعات");
  });
});

test("نسبة العربون الفارغة تخفي خيار العربون عند الاعتماد، وبنسبة يظهر", async ({ browser }) => {
  const customer = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const cp = await customer.newPage();
  await loginLocal(cp, "0500000004");
  // البذر يلزمه عميل داخل برقم اختبار: يُفحص بعد الدخول لا قبله
  test.skip(!(await seedAvailable(cp)), "البذر متاح على القاعدة المحلية فقط");
  const seeded = await seedOrder(cp, "requested_pickup");
  await customer.close();

  const leaderCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const lp = await leaderCtx.newPage();
  await loginStaff(lp, "leader", { next: `/admin/orders/${seeded.code}` });
  const open = async () => {
    await lp.getByRole("button", { name: "اعتمد الطلب", exact: true }).click();
    return lp.getByRole("dialog", { name: new RegExp(`اعتمد الطلب ${seeded.code}`) });
  };

  let dialog = await open();
  await expect(dialog.getByText("العربون غير مفعّل")).toBeVisible();
  await expect(dialog.getByRole("radio", { name: /عربون/ })).toHaveCount(0);
  await lp.keyboard.press("Escape");

  await lp.goto("/admin/settings?tab=booking");
  const pricing = lp.getByRole("region", { name: "إظهار الأسعار والعربون" });
  await pricing.getByLabel("نسبة العربون (%)").fill("30");
  await saveGroup(lp, "إظهار الأسعار والعربون", "احفظ الأسعار والعربون");

  await lp.goto(`/admin/orders/${seeded.code}`);
  dialog = await open();
  await expect(dialog.getByRole("radio", { name: /عربون.*30%/ })).toBeVisible();
  await lp.keyboard.press("Escape");

  // إرجاع الإعداد: فارغ يخفي الخيار
  await lp.goto("/admin/settings?tab=booking");
  await lp.getByRole("region", { name: "إظهار الأسعار والعربون" }).getByLabel("نسبة العربون (%)").fill("");
  await saveGroup(lp, "إظهار الأسعار والعربون", "احفظ الأسعار والعربون");
  await leaderCtx.close();
});

test("المشرف لا يفتح الإعدادات ويفتح التقارير", async ({ page }) => {
  await loginStaff(page, "supervisor", { next: "/admin" });
  await expect(page.getByRole("link", { name: /^الإعدادات/ })).toHaveCount(0);
  await expectUnavailable(page, "/admin/settings");
  await page.goto("/admin/reports");
  await expect(page.locator("main#main h1")).toContainText("التقارير");
  await expect(page.getByRole("navigation", { name: "أقسام التقارير" })).toBeVisible();
  // الربح للقائد وحده
  await expect(page.getByRole("link", { name: "الربح" })).toHaveCount(0);
});

test("القائد يرى تبويب الربح وروابط المحاسبة في التقارير", async ({ page }) => {
  await loginStaff(page, "leader", { next: "/admin/reports" });
  const nav = page.getByRole("navigation", { name: "أقسام التقارير" });
  for (const tab of ["الطلبات والمبيعات", "القطع والطلب المفقود", "التقييمات والمطابقة", "الشحن", "حد الضريبة", "المدفوعات", "الفواتير", "إغلاق الكاش", "الربح"]) {
    await expect(nav.getByRole("link", { name: tab, exact: true })).toBeVisible();
  }
});

test("تصدير CSV لتقرير الطلبات: UTF-8 بعلامة BOM وترويسة عربية", async ({ page }) => {
  await loginStaff(page, "supervisor", { next: "/admin/reports?range=90d" });
  const section = page.getByRole("region", { name: "الطلبات", exact: true });
  const [download] = await Promise.all([page.waitForEvent("download"), section.getByRole("button", { name: "نزّل CSV" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^td-orders-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv$/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  const bytes = Buffer.concat(chunks);
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const text = bytes.toString("utf8").slice(1);
  expect(text.split("\r\n")[0]).toBe("رمز الطلب,النوع,المرحلة,حالة الدفع,وقت الإرسال,وقت الاعتماد,وقت الدفع,وقت التسليم,طريقة الاستلام,الإجمالي (ر.س)");
});

test("تقرير حد الضريبة: المقياس وحد 375,000", async ({ page }) => {
  await loginStaff(page, "leader", { next: "/admin/reports/vat" });
  await expect(page.locator("main#main h1")).toContainText("حد التسجيل");
  await expect(page.getByRole("meter", { name: "نسبة الإيرادات من حد التسجيل" })).toBeVisible();
  await expect(page.locator("main#main")).toContainText("375,000");
});
