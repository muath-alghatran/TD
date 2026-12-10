import { expect, test } from "@playwright/test";
import { loginDemo, openAdminRequest, pickListVehicle, sendOnWhatsApp, stubWhatsApp } from "./helpers";

test("دخول تجريبي، ثم حجز على التقويم، ثم اعتماد من اللوحة، والحالة تتحدث عند العميل", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await stubWhatsApp(context);
  const customer = await context.newPage();

  await loginDemo(customer);
  await expect(customer.getByText("داخل باسم سعد")).toBeVisible();

  // الحجز على التقويم
  await customer.goto("/booking?service=battery");
  await expect(customer.getByRole("grid")).toBeVisible();
  // الرابط اختار «بطارية»: خانة اختيار مؤشَّرة، وشريحتها في سطر «اخترت»
  await expect(customer.getByRole("checkbox", { name: /^بطارية/ })).toBeChecked();
  await expect(customer.locator(".svc-chip")).toHaveText(["بطارية"]);
  // كل جمعة معطّلة (مغلقة أو ماضية) في الشهر الحالي والقادم، والأيام الماضية معطّلة
  for (let month = 0; month < 2; month++) {
    const fridays = customer.locator('.cal-day[aria-label^="الجمعة"]');
    expect(await fridays.count()).toBeGreaterThan(3);
    for (const friday of await fridays.all()) await expect(friday).toHaveAttribute("aria-disabled", "true");
    if (month === 0) await customer.getByRole("button", { name: "الشهر التالي" }).click();
  }
  await expect(customer.locator(".cal-day.is-closed").first()).toBeVisible();
  await customer.getByRole("button", { name: "الشهر السابق" }).click();
  await expect(customer.getByRole("button", { name: "الشهر السابق" })).toBeDisabled();
  // الحجز يبدأ من الغد: يوم اليوم معطّل، وتحت التقويم رابط واتساب لموعد اليوم
  await expect(customer.locator(".cal-day.is-today")).toHaveAttribute("aria-disabled", "true");
  await expect(customer.getByRole("link", { name: "موعد اليوم؟ كلّمنا على واتساب" })).toBeVisible();
  await customer.locator('.cal-day:not([aria-disabled="true"])').first().click();
  // الفترة ثم الوقت: أول خيار متاح (الضغط على البطاقة الظاهرة، والراديو نفسه مخفي بصرياً)
  await customer.locator('fieldset:has(> legend:text-is("الفترة")) .choice-opt:not(.is-disabled)').first().click();
  const slot = customer.locator('fieldset:has(> legend:text-is("الوقت")) .choice-opt:not(.is-disabled)').first();
  await slot.click();
  await expect(slot.locator("input")).toBeChecked();
  await pickListVehicle(customer, "هيونداي", "أكسنت", "2017-2023");
  await expect(customer.getByText("هذا طلب حجز، والاعتماد يوصلك على واتساب.")).toBeVisible();
  await customer.getByRole("button", { name: "أرسل طلب الحجز" }).click();
  await expect(customer.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();

  await customer.goto("/orders");
  const status = customer.locator(".order-row .live-badge").first();
  await expect(status).toHaveText("تحت المراجعة");

  // اللوحة في نافذة ثانية: اعتماد بمبلغ كامل وإرسال على واتساب
  const admin = await context.newPage();
  await admin.goto("/admin");
  await openAdminRequest(admin, "حجز");
  await admin.getByLabel("المبلغ (ر.س)").fill("150");
  await expect(admin.locator(".adm-msg-body")).toContainText("هلا سعد");
  const wa = await sendOnWhatsApp(admin);
  expect(wa).toContain("wa.me/966551234567");

  // نافذة العميل تتحدث بلا إعادة تحميل
  await expect(status).toHaveText("معتمد");
  await customer.locator(".order-row").first().click();
  await expect(customer.getByText("رابط الدفع يوصلك على واتساب. الدفع الإلكتروني عبر ميسّر قريباً.")).toBeVisible();
  await context.close();
});
