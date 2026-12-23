import { expect, test } from "@playwright/test";
import { loginLocalInDialog, REPLY_DUE_PATTERN, replyDueLine } from "./flows-helpers";
import { pickListVehicle, stubWhatsApp } from "./helpers";

test("طلب طقم مفاتيح لجيل السيارة يُكتب في القاعدة «تحت المراجعة» بموعد رد فعلي وقاعدة الـ12 ساعة", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await stubWhatsApp(context);
  const customer = await context.newPage();

  await customer.goto("/keys");
  await expect(customer.getByRole("heading", { level: 1, name: "طقم مفاتيح لسيارتك" })).toBeVisible();
  // قبل اختيار السيارة: نوعا الأطقم للقراءة، ولا خيار توصيل في الصفحة كلها
  await expect(customer.locator(".kset-static")).toHaveCount(2);
  await expect(customer.getByText("توصيل")).toHaveCount(0);

  // المتجر يبدأ بالسيارة: ماركة ثم موديل ثم جيل، وينتهي بأطقم الجيل
  await pickListVehicle(customer, "تويوتا", "كامري", "2017-2024");
  await expect(customer.getByRole("heading", { name: "أطقم تويوتا كامري 2017-2024" })).toBeVisible();
  const sets = customer.locator(".kset-opt");
  await expect(sets).toHaveCount(2);
  await expect(sets.locator(".kset-name")).toHaveText(["طقم مفاتيح بصمة", "طقم مفاتيح عادي"]);
  for (const line of ["مفتاحان مع البرمجة", "صورة توضيحية"]) await expect(sets.nth(0)).toContainText(line);
  // السعر: مبلغ شامل الضريبة من جدول الأسعار، أو «السعر بعد التأكيد» إن لم يضعه القائد
  await expect(sets.nth(0).locator(".kset-price")).toHaveText(/ر\.س|السعر بعد التأكيد/);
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
  await loginLocalInDialog(customer, "0500000006");
  await expect(customer.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  await expect(replyDueLine(customer)).toHaveText(REPLY_DUE_PATTERN);
  await expect(customer.locator(".sent-rule")).toContainText("نرد خلال 12 ساعة من إرسال طلبك");
  await customer.getByRole("link", { name: "عرض طلباتي" }).click();
  const status = customer.locator(".job-head .live-badge");
  await expect(status).toHaveText("تحت المراجعة");
  // الطلب باسم الطقم وسيارته، والاستلام واحد: برمجة في المركز
  await expect(customer.getByRole("heading", { level: 1, name: "طقم مفاتيح بصمة" })).toBeVisible();
  await expect(customer.locator(".job-head")).toContainText("تويوتا كامري 2017-2024");
  await expect(customer.locator(".req-details")).toContainText("برمجة في المركز");
  await context.close();
});
