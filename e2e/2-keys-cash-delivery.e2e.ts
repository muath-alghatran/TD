import { expect, test } from "@playwright/test";
import { loginInDialog, openAdminRequest, pickListVehicle, sendOnWhatsApp, stubWhatsApp } from "./helpers";

test("طلب طقم مفاتيح لجيل السيارة، ثم اعتماد بعربون، ثم تأكيد الكاش من المشرف، ثم المراحل حتى «تم التسليم»", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await stubWhatsApp(context);
  const customer = await context.newPage();

  await customer.goto("/keys");
  await expect(customer.getByRole("heading", { level: 1, name: "طقم مفاتيح لسيارتك" })).toBeVisible();
  // قبل اختيار السيارة: نوعا الأطقم للقراءة. لا سعر ولا خيار توصيل في الصفحة كلها
  await expect(customer.locator(".kset-static")).toHaveCount(2);
  await expect(customer.getByText("ر.س")).toHaveCount(0);
  await expect(customer.getByText("توصيل")).toHaveCount(0);

  // المتجر يبدأ بالسيارة: ماركة ثم موديل ثم جيل، وينتهي بأطقم الجيل
  await pickListVehicle(customer, "تويوتا", "كامري", "2017-2024");
  await expect(customer.getByRole("heading", { name: "أطقم تويوتا كامري 2017-2024" })).toBeVisible();
  const sets = customer.locator(".kset-opt");
  await expect(sets).toHaveCount(2);
  await expect(sets.locator(".kset-name")).toHaveText(["طقم مفاتيح بصمة", "طقم مفاتيح عادي"]);
  for (const line of ["مفتاحان مع البرمجة", "السعر بعد التأكيد", "صورة توضيحية"]) await expect(sets.nth(0)).toContainText(line);
  await expect(customer.getByRole("radio", { name: /ما أعرف، حددوه لي/ })).toBeVisible();

  // «اطلب الطقم» بلا اختيار طقم: رسالة، ولا يُرسل شيء
  const order = customer.getByRole("button", { name: "اطلب الطقم" });
  // الزر aria-disabled لكنه يُضغط ويقول وش الناقص
  await expect(order).toHaveAttribute("aria-disabled", "true");
  await order.click({ force: true });
  await expect(customer.locator(".form-error")).toContainText("اختر الطقم");
  await sets.nth(0).click();
  await expect(customer.getByRole("radio", { name: /طقم مفاتيح بصمة/ })).toBeChecked();
  await expect(customer.locator(".form-error")).toHaveCount(0);

  // «اطلب الطقم» بلا دخول يفتح الدخول، ثم يكمل بنفس البيانات
  await order.click();
  await loginInDialog(customer);
  await expect(customer.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  await expect(customer.locator(".sent-say")).toContainText("خلال 12 ساعة كحد أقصى يوصلك على واتساب التأكيد والمبلغ، كامل أو عربون، ورابط الدفع.");
  await customer.getByRole("link", { name: "عرض طلباتي" }).click();
  const status = customer.locator(".job-head .live-badge");
  await expect(status).toHaveText("تحت المراجعة");
  // الطلب باسم الطقم وسيارته، والاستلام واحد: برمجة في المركز
  await expect(customer.getByRole("heading", { level: 1, name: "طقم مفاتيح بصمة" })).toBeVisible();
  await expect(customer.locator(".job-head")).toContainText("تويوتا كامري 2017-2024");
  await expect(customer.locator(".req-details")).toContainText("برمجة في المركز");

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
  await expect(admin.getByRole("link", { name: "وثيقة الصيانة" })).toBeVisible();
  await expect(customer.getByRole("link", { name: "وثيقة الصيانة" })).toBeVisible();
  await context.close();
});
