import { expect, test } from "@playwright/test";
import { loginLocal } from "./flows-helpers";
import { seedOrder } from "./orders-helpers";

const PHONE = "0500000006";

test("وثيقة ثم تحقق: حجز يُسلَّم في المركز فتصدر وثيقته من القاعدة، ويتحقق منها برمزها بجوال مموّه", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const customer = await context.newPage();
  await loginLocal(customer, PHONE);
  const order = await seedOrder(customer, "delivered_booking");

  // طلب مسلَّم من المركز: زر «وثيقة الصيانة» وفاتورته
  await customer.goto(`/orders/${order.id}`);
  await expect(customer.locator(".live-badge").first()).toHaveText("تم التسليم");
  await expect(customer.getByText("تم التسليم. وثيقة الصيانة فيها الخدمات المنفذة والقطع المركبة والكشفية والضمان.")).toBeVisible();
  await customer.getByRole("link", { name: "وثيقة الصيانة" }).click();
  await customer.waitForURL(/\/orders\/[^/]+\/document$/);

  const doc = customer.locator("article.cert");
  await expect(doc.getByRole("heading", { level: 1, name: "وثيقة صيانة السيارة" })).toBeVisible();
  await expect(customer.locator("h1")).toHaveCount(1);
  await expect(customer.locator("main#main")).toHaveCount(1);
  const number = order.code.replace(/^TD-/, "TD-K-");
  await expect(doc.locator(".cert-meta")).toContainText(number);
  // في بيئة التجربة تُختم الوثيقة «نموذج»
  await expect(doc.locator(".cert-banner")).toContainText("نموذج");
  const vehicle = doc.locator(".cert-vehicle");
  await expect(vehicle).toContainText("كامري");
  await expect(vehicle).toContainText("غير مسجّل");
  await expect(doc.locator(".cert-services")).toHaveText("ميزان أذرعة بالكمبيوتر");
  // الكشفية حسب الخدمة المحجوزة: الميزان وحده
  await expect(doc.getByRole("heading", { level: 3, name: /^الكهرباء/ })).toHaveCount(0);
  // حجز بلا قطع: قسم القطع المركبة مخفي
  await expect(doc.getByRole("heading", { name: "القطع المركبة" })).toHaveCount(0);
  // الضمان، والجوال مموّهاً: آخر 3 أرقام فقط
  await expect(doc.getByRole("heading", { level: 2, name: "الضمان" })).toBeVisible();
  await expect(doc.locator(".cert-warranty-facts")).toContainText("•••••••006");
  expect(await customer.locator("main#main").innerHTML()).not.toContain(PHONE);
  // رمز QR ورابط التحقق نصاً، ولا سعر في الوثيقة
  await expect(doc.getByRole("img", { name: "رمز QR للتحقق من الوثيقة" })).toBeVisible();
  await expect(doc.locator(".cert-link")).toContainText("/verify/");
  await expect(doc).not.toContainText("ر.س");

  // تنسيق الطباعة: الوثيقة وحدها بلا أشرطة
  await customer.emulateMedia({ media: "print" });
  await expect(doc).toBeVisible();
  for (const chrome of [".topbar", ".back-row", ".actionbar", ".site-header", ".doc-hint"]) await expect(customer.locator(chrome).first()).toBeHidden();
  await customer.emulateMedia({ media: "screen" });

  // صفحة التحقق برمز الوثيقة: «صحيحة» بنفس الرقم، بلا صور ولا رقم كامل
  await expect(customer.getByRole("button", { name: "اطبع A4" })).toBeVisible();
  await customer.getByRole("link", { name: "صفحة التحقق" }).click();
  await customer.waitForURL(/\/verify\/[^/]+$/);
  await expect(customer.getByRole("heading", { level: 1, name: "وثيقة صحيحة" })).toBeVisible();
  const verify = customer.locator("main#main");
  await expect(verify).toContainText(number);
  await expect(verify).toContainText("نموذج");
  await expect(verify).toContainText("كامري");
  await expect(verify).toContainText("•••••••006");
  await expect(verify.getByRole("heading", { name: "حالة الضمان اليوم" })).toBeVisible();
  await expect(verify.locator("table")).toHaveCount(0);
  expect(await verify.innerHTML()).not.toContain(PHONE);

  // الزائر برمز الوثيقة بلا دخول (ما يفتحه QR): نفس الصفحة من الخادم
  const url = new URL(customer.url());
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(url.pathname);
  await expect(visitor.getByRole("heading", { level: 1, name: "وثيقة صحيحة" })).toBeVisible();
  await visitor.close();

  // رمز غير موجود: «غير موجودة» — ومن الخادم نفسه، فيقرؤها الزائر بلا JavaScript
  await customer.goto("/verify/not-a-real-token");
  await expect(customer.getByRole("heading", { level: 1, name: "الوثيقة غير موجودة" })).toBeVisible();
  const missingHtml = await (await context.request.get("/verify/not-a-real-token")).text();
  expect(missingHtml).toMatch(/<h1[^>]*>الوثيقة غير موجودة<\/h1>/);
  expect(missingHtml).not.toContain("وثيقة صحيحة");
  expect(missingHtml).toMatch(/<meta name="robots" content="[^"]*noindex/);

  // وثيقة المثال من الجدول: صحيحة من الخادم، بقطعها وجودتها وضمان كل بند
  const sampleHtml = await (await context.request.get("/verify/sample")).text();
  expect(sampleHtml).toMatch(/<h1[^>]*>وثيقة صحيحة<\/h1>/);
  expect(sampleHtml).not.toContain("الوثيقة غير موجودة");
  await customer.goto("/verify/sample");
  const sample = customer.locator("main#main");
  await expect(sample).toContainText("TD-K-SAMPLE");
  await expect(sample).toContainText("جودة وكالة");
  await expect(sample).toContainText("مدة الضمان تتحدد مع تأكيد السعر");
  await expect(sample).toContainText("•••••••123");

  // غير صاحب الطلب (بلا دخول): لا تُعرض الوثيقة، ورسالة واضحة بطريق الدخول
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(`/orders/${order.id}/document`);
  await expect(anon.getByRole("heading", { level: 1, name: "سجّل دخولك أول" })).toBeVisible();
  await expect(anon.locator("article.cert")).toHaveCount(0);
  await context.close();
});
