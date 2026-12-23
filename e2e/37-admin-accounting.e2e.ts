import { readFileSync } from "node:fs";
import { expect, test, type Browser } from "@playwright/test";
import { loginStaff, type LocalStaffUser, expectUnavailable } from "./admin-helpers";
import { loginLocal } from "./flows-helpers";
import { seedOrder } from "./orders-helpers";

/**
 * المحاسبة المبسطة في لوحة التحكم (docs/brief-v3.0.md §5.8، ومعايير القبول «الفاتورة» و«التسلسل» و«الضريبة»):
 * صفحة طباعة الفاتورة (/admin/invoices/<id>) فيها رمز QR والجوال مخفي جزئياً وزرا A4 و80 مم، والمشرف يرسل
 * إغلاق كاش اليوم والقائد يعتمده بفرقه ظاهراً، وسجل المدفوعات والفواتير للقائد. الطلب المسلَّم بفاتورته
 * من بذر الاختبار (src/app/orders/dev-seed) على القاعدة المحلية فقط. المسارات بالبادئة /admin.
 */

async function staffPage(browser: Browser, user: LocalStaffUser, next: string) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const page = await context.newPage();
  await loginStaff(page, user, { next });
  return { page, close: () => context.close() };
}

test("صفحة طباعة الفاتورة: QR والجوال مخفي جزئياً وأزرار الطباعة", async ({ browser }) => {
  // عميل داخل برقم اختبار يبذر طلباً مسلَّماً بفاتورته
  const customerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const customer = await customerContext.newPage();
  await loginLocal(customer, "0500000005", "عميل المحاسبة");
  const seeded = await seedOrder(customer, "delivered_pickup").catch(() => null);
  test.skip(!seeded, "البذر غير متاح على هذي القاعدة");
  await customerContext.close();

  const sup = await staffPage(browser, "supervisor", "/admin/reports/invoices");
  await expect(sup.page.getByRole("heading", { level: 1, name: "الفواتير" })).toBeVisible();
  // آخر 30 يوماً تشمل فاتورة اليوم
  await sup.page.getByRole("link", { name: seeded!.code }).first().waitFor();
  const row = sup.page.getByRole("row").filter({ hasText: seeded!.code }).first();
  await row.getByRole("link").first().click();
  await sup.page.waitForURL(/\/admin\/invoices\/[0-9a-f-]{36}$/);

  const main = sup.page.locator("main#main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(main.locator("svg.qr")).toBeVisible();
  await expect(main.locator(".inv")).toContainText("•");
  await expect(main.locator(".inv")).not.toContainText("0500000005");
  await expect(main.getByRole("button", { name: "اطبع A4" })).toBeVisible();
  await expect(main.getByRole("button", { name: "اطبع إيصال 80 مم" })).toBeVisible();
  await expect(main.getByRole("link", { name: "افتح الصفحة العامة" })).toHaveAttribute("href", /\/invoice\/.+/);
  // المشرف بكل الصلاحيات القابلة للمنح يملك الاسترداد: زر الإشعار الدائن ظاهر، وبالتأكيد يقول ما يحدث
  await main.getByRole("button", { name: "ألغِ بإشعار دائن" }).click();
  const dialog = sup.page.getByRole("dialog", { name: /بإشعار دائن/ });
  await expect(dialog).toContainText("الفاتورة الأصلية تبقى في السجل");
  await expect(dialog.getByRole("button", { name: "أصدر الإشعار الدائن" })).toBeDisabled();
  await dialog.getByRole("button", { name: "رجوع" }).click();
  await sup.close();

});

test("المشرف يرسل إغلاق كاش اليوم والقائد يعتمده والفرق ظاهر", async ({ browser }) => {
  const sup = await staffPage(browser, "supervisor", "/admin/cash");
  await expect(sup.page.getByRole("heading", { level: 1, name: "إغلاق كاش اليوم" })).toBeVisible();
  await sup.page.getByLabel(/المعدود في الدرج/).fill("125.50");
  await expect(sup.page.getByText("الفرق").first()).toBeVisible();
  await sup.page.getByRole("button", { name: /أرسل الإغلاق للقائد|عدّل الإغلاق وأرسله/ }).click();
  const confirm = sup.page.getByRole("dialog", { name: /إرسال إغلاق كاش/ });
  await expect(confirm).toContainText("125.5");
  await confirm.getByRole("button", { name: "أرسل الإغلاق" }).click();
  await expect(confirm).toBeHidden();
  await expect(sup.page.getByText("أُرسل، بانتظار القائد")).toBeVisible();
  await sup.close();

  const leader = await staffPage(browser, "leader", "/admin/reports/cash");
  await expect(leader.page.getByRole("heading", { level: 1, name: "إغلاق الكاش" })).toBeVisible();
  const row = leader.page.getByRole("row").filter({ hasText: "بانتظار اعتمادك" }).first();
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "اعتمد الإغلاق" }).click();
  const dialog = leader.page.getByRole("dialog", { name: /اعتماد إغلاق/ });
  await expect(dialog).toContainText("بعد الاعتماد يُقفل الإغلاق");
  await dialog.getByRole("button", { name: "اعتمد الإغلاق" }).click();
  await expect(dialog).toBeHidden();
  await expect(leader.page.getByRole("row").filter({ hasText: "معتمد" }).first()).toBeVisible();
  await leader.close();

  // بعد الاعتماد يُقفل على المشرف
  const again = await staffPage(browser, "supervisor", "/admin/cash");
  await expect(again.page.getByText(/اعتمده القائد/)).toBeVisible();
  await expect(again.page.getByLabel(/المعدود في الدرج/)).toHaveCount(0);
  await again.close();
});

test("الربح التقديري وإغلاق الكاش للقائد وحده، وسجل المدفوعات بصلاحية التقارير", async ({ browser }) => {
  // دفعة اليوم يبذرها الاختبار نفسه، حتى لا يعتمد ملف التصدير على حركات اختبار آخر
  const customerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const customer = await customerContext.newPage();
  await loginLocal(customer, "0500000005", "عميل المحاسبة");
  const seeded = await seedOrder(customer, "delivered_pickup").catch(() => null);
  await customerContext.close();

  const leader = await staffPage(browser, "leader", "/admin/reports/profit");
  await expect(leader.page.getByRole("heading", { level: 1, name: "الربح التقديري" })).toBeVisible();
  await expect(leader.page.getByRole("list", { name: "ملخص الربح التقديري" })).toBeVisible();
  await leader.page.goto("/admin/reports/payments");
  await expect(leader.page.getByRole("heading", { level: 1, name: "سجل المدفوعات" })).toBeVisible();
  // ملف التصدير: وقت كل حركة بتوقيت المركز «YYYY-MM-DD HH:MM» كما تعرضه الشاشة، لا اللحظة المحفوظة بـUTC، والمبلغ رقم (القرار 384)
  const [download] = await Promise.all([leader.page.waitForEvent("download"), leader.page.getByRole("button", { name: "صدّر CSV" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^payments-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv$/);
  const csvLines = readFileSync(await download.path(), "utf8").replace(/^\uFEFF/, "").trimEnd().split("\r\n");
  expect(csvLines[0]).toBe("الوقت,الطلب,النوع,الطريقة,المبلغ (ريال),المرجع,الموظف,طوبق,ملاحظة");
  if (seeded) expect(csvLines.filter((line) => line.split(",")[1] === seeded.code).length, "دفعة الطلب المبذور في الملف").toBeGreaterThan(0);
  for (const line of csvLines.slice(1)) {
    const cells = line.split(",");
    expect(cells[0], line).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    expect(cells[4], line).toMatch(/^-?\d+\.\d{2}$/);
  }
  await leader.close();

  const sup = await staffPage(browser, "supervisor", "/admin/reports/payments");
  await expect(sup.page.getByRole("heading", { level: 1, name: "سجل المدفوعات" })).toBeVisible();
  await expectUnavailable(sup.page, "/admin/reports/profit");
  await expectUnavailable(sup.page, "/admin/reports/cash");
  await sup.close();
});
