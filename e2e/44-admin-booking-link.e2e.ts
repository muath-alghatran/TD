import { expect, test } from "@playwright/test";
import { loginStaff } from "./admin-helpers";
import { loginLocal } from "./flows-helpers";
import { pickListVehicle } from "./helpers";

/**
 * الربط (docs/brief-v3.0.md §8): حجز ميزان من الجوال يظهر في «اليوم» على الآيباد خلال ثوانٍ (e2e/32 يغطي
 * خدمتين و«أخرى»)، وهنا الشطر الثاني: بعد اعتماد المشرف الموعد يصير «معتمد» في «طلباتي» عند العميل، وقبله
 * «تحت المراجعة».
 */
test("الحجز يظهر عند العميل «تحت المراجعة» ثم «معتمد» بعد اعتماد المشرف", async ({ browser }) => {
  const customerCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const customer = await customerCtx.newPage();
  await loginLocal(customer, "0500000007");
  await customer.goto("/booking?service=alignment");
  await customer.locator('.cal-day:not([aria-disabled="true"])').first().click();
  await customer.locator('fieldset:has(> legend:text-is("الفترة")) .choice-opt:not(.is-disabled)').first().click();
  await customer.locator('fieldset:has(> legend:text-is("الوقت")) .choice-opt:not(.is-disabled)').first().click();
  await pickListVehicle(customer, "هيونداي", "أكسنت", "2017-2023");
  await customer.getByRole("button", { name: "أرسل طلب الحجز" }).click();
  await expect(customer.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  const code = ((await customer.locator(".sent-meta").textContent()) ?? "").match(/TD-[A-Z0-9-]+/)?.[0] ?? "";
  expect(code).toMatch(/^TD-/);

  await customer.goto("/orders");
  const row = customer.getByRole("link", { name: new RegExp(code) }).first();
  await expect(row).toContainText("تحت المراجعة");

  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const admin = await ctx.newPage();
  await loginStaff(admin, "supervisor", { next: `/admin/orders/${code}` });
  await admin.getByRole("button", { name: "اعتمد الطلب", exact: true }).click();
  const dialog = admin.getByRole("dialog", { name: new RegExp(`اعتمد الطلب ${code}`) });
  await dialog.getByRole("radio", { name: /كاش في المركز/ }).check();
  await dialog.getByRole("button", { name: /^اعتمد الطلب بمبلغ/ }).click();
  await expect(dialog).toBeHidden();
  await ctx.close();

  await customer.goto("/orders");
  await expect(customer.getByRole("link", { name: new RegExp(code) }).first()).toContainText("معتمد");
  await customerCtx.close();
});
