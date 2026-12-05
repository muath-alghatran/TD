import { expect, test } from "@playwright/test";
import { loginInDialog, openAdminRequest, pickListVehicle, sendOnWhatsApp, stubWhatsApp } from "./helpers";

test("طلب مفتاح بتركيب في المركز، ثم اعتماد بعربون، ثم تأكيد الكاش من المشرف، ثم المراحل حتى «تم التسليم»", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await stubWhatsApp(context);
  const customer = await context.newPage();

  await customer.goto("/keys");
  await expect(customer.getByRole("heading", { name: "مفاتيح جديدة لسيارتك" })).toBeVisible();
  await pickListVehicle(customer, "تويوتا", "toyota-camry", "2020");
  await customer.getByText("بصمة", { exact: true }).click();
  await customer.getByText("تركيب وبرمجة في المركز").click();
  // «أرسل الطلب» بلا دخول يفتح الدخول، ثم يكمل بنفس البيانات
  await customer.getByRole("button", { name: "أرسل الطلب" }).click();
  await loginInDialog(customer);
  await expect(customer.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  await expect(customer.locator(".sent-say")).toContainText("خلال 12 ساعة كحد أقصى يوصلك على واتساب التأكيد والمبلغ، كامل أو عربون، ورابط الدفع.");
  await customer.getByRole("link", { name: "عرض طلباتي" }).click();
  const status = customer.locator(".job-head .live-badge");
  await expect(status).toHaveText("تحت المراجعة");

  const admin = await context.newPage();
  await admin.goto("/admin");
  await openAdminRequest(admin, "مفاتيح");
  await admin.locator(".adm-panel").getByText("عربون", { exact: true }).click();
  await admin.getByLabel("المبلغ (ر.س)").fill("200");
  await expect(admin.locator(".adm-msg-body")).toContainText("200 ر.س (عربون)");
  await sendOnWhatsApp(admin);
  await expect(status).toHaveText("معتمد");

  // تأكيد استلام الكاش للمشرف فقط
  await admin.getByText("المدير", { exact: true }).click();
  await expect(admin.getByRole("button", { name: "تأكيد استلام الكاش" })).toHaveCount(0);
  await admin.getByText("المشرف", { exact: true }).click();
  await admin.getByRole("button", { name: "تأكيد استلام الكاش" }).click();
  await expect(status).toHaveText("مدفوع");

  for (const [stage, label] of [
    ["التجهيز", "قيد التجهيز"],
    ["التركيب", "قيد التركيب"],
    ["جاهز للاستلام", "جاهز للاستلام"],
    ["تم التسليم", "تم التسليم"],
  ]) {
    await admin.locator(".adm-stages").getByRole("button", { name: stage, exact: true }).click();
    await expect(status).toHaveText(label);
  }
  await expect(admin.getByRole("link", { name: "رابط الكشفية" })).toBeVisible();
  await expect(customer.getByRole("link", { name: "افتح الكشفية" })).toBeVisible();
  await context.close();
});
