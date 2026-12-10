import { expect, test } from "@playwright/test";
import { loginDemo, openAdminRequest, pickListVehicle, sendOnWhatsApp, stubWhatsApp } from "./helpers";

const PHONE = "0551234567";

test("وثيقة ثم تحقق: حجز ميزان يُسلَّم، فتصدر وثيقته بكشفية الميزان، ويتحقق منها برمزها، وتظهر في كراجي", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await stubWhatsApp(context);
  const customer = await context.newPage();
  await loginDemo(customer, "سعد", PHONE);

  // العميل يحجز ميزان بسيارة من القائمة — تُحفظ في كراجي ويحمل الطلب معرّفها
  await customer.goto("/booking?service=alignment");
  await expect(customer.getByRole("grid")).toBeVisible();
  await customer.locator('.cal-day:not([aria-disabled="true"])').first().click();
  await customer.locator('fieldset:has(> legend:text-is("الفترة")) .choice-opt:not(.is-disabled)').first().click();
  await customer.locator('fieldset:has(> legend:text-is("الوقت")) .choice-opt:not(.is-disabled)').first().click();
  await pickListVehicle(customer, "هيونداي", "أكسنت", "2017-2023");
  await customer.getByRole("button", { name: "أرسل طلب الحجز" }).click();
  await expect(customer.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();

  await customer.goto("/orders");
  const status = customer.locator(".order-row .live-badge").first();
  await expect(status).toHaveText("تحت المراجعة");

  // المشرف يعتمد، ويؤكد الدفع، وينقل الطلب مرحلة مرحلة إلى «تم التسليم»
  const admin = await context.newPage();
  await admin.goto("/admin");
  await openAdminRequest(admin, "حجز");
  await admin.getByLabel("المبلغ (ر.س)").fill("150");
  await sendOnWhatsApp(admin);
  await expect(status).toHaveText("معتمد");
  await admin.getByRole("button", { name: "تأكيد الدفع (محاكاة ميسّر)" }).click();
  await expect(status).toHaveText("مدفوع");
  for (const stage of ["التجهيز", "التركيب", "جاهز للاستلام", "تم التسليم"]) {
    await admin.locator(".adm-stages").getByRole("button", { name: stage, exact: true }).click();
  }
  await expect(status).toHaveText("تم التسليم");
  // الوثيقة تولّدت لحظة التسليم، ورابطها في اللوحة لهذا الطلب لا للنموذج
  await expect(admin.getByRole("link", { name: "وثيقة الصيانة" })).toHaveAttribute("href", /\/orders\/[^/]+\/document\?from=admin$/);
  const stored = await admin.evaluate(() => JSON.parse(localStorage.getItem("td-demo-documents") ?? "[]") as { number: string; token: string; sample: boolean }[]);
  expect(stored).toHaveLength(1);
  expect(stored[0].sample).toBe(true);
  expect(stored[0].token).toMatch(/^[0-9a-f]{32}$/);
  const number = stored[0].number;
  expect(number).toMatch(/^TD-K-\d{5}$/);

  // العميل يفتح الطلب المسلَّم ← «وثيقة الصيانة»
  await customer.locator(".order-row").first().click();
  await expect(customer.getByText("تم التسليم. وثيقة الصيانة فيها الخدمات المنفذة والقطع المركبة والكشفية والضمان.")).toBeVisible();
  await customer.getByRole("link", { name: "وثيقة الصيانة" }).click();
  await customer.waitForURL(/\/orders\/[^/]+\/document$/);

  const doc = customer.locator("article.cert");
  await expect(doc.getByRole("heading", { level: 1, name: "وثيقة صيانة السيارة" })).toBeVisible();
  await expect(customer.locator("h1")).toHaveCount(1);
  await expect(customer.locator("main#main")).toHaveCount(1);
  await expect(doc.locator(".cert-meta")).toContainText(number);
  await expect(doc.locator(".cert-banner")).toContainText("نموذج");
  // السيارة: الماركة والموديل والجيل، ورقم الهيكل غير مسجّل
  const vehicle = doc.locator(".cert-vehicle");
  await expect(vehicle).toContainText("هيونداي");
  await expect(vehicle).toContainText("أكسنت");
  await expect(vehicle).toContainText("2017-2023");
  await expect(vehicle).toContainText("غير مسجّل");
  await expect(doc.getByText("اللوحة")).toHaveCount(0);
  await expect(doc.locator(".cert-services")).toHaveText("ميزان أذرعة بالكمبيوتر");
  // الكشفية حسب الخدمة المحجوزة: الميزان وحده، بزوايا العجلات الأربع وعلامة «خارج المدى» نصاً
  await expect(doc.getByRole("heading", { level: 3, name: /^الميزان/ })).toBeVisible();
  await expect(doc.getByRole("heading", { level: 3, name: /^الكهرباء/ })).toHaveCount(0);
  await expect(doc.locator("table.cert-angles")).toHaveCount(4);
  await expect(doc.getByRole("table", { name: "العجلة الأمامية اليسار" })).toContainText("كاستر");
  await expect(doc.getByRole("table", { name: "العجلة الخلفية اليمين" })).not.toContainText("كاستر");
  await expect(doc.locator(".cert-flag")).toHaveCount(4);
  await expect(doc.locator(".cert-out").first()).toContainText("خارج المدى");
  await expect(doc.locator(".cert-out").first()).toContainText("-1.40°");
  // حجز بلا قطع: قسم القطع المركبة مخفي
  await expect(doc.getByRole("heading", { name: "القطع المركبة" })).toHaveCount(0);
  // خانتا الصور باسميهما، فارغتان بلا صورة مصطنعة
  const photos = doc.locator(".cert-photo");
  await expect(photos).toHaveCount(2);
  await expect(photos.nth(0)).toContainText("قبل");
  await expect(photos.nth(1)).toContainText("بعد");
  await expect(doc.getByText("تُرفع الصورة من لوحة التحكم")).toHaveCount(2);
  await expect(photos.locator("img")).toHaveCount(0);
  // الضمان، والجوال مموّهاً: آخر 3 أرقام فقط
  await expect(doc.getByRole("heading", { level: 2, name: "الضمان" })).toBeVisible();
  await expect(doc.locator(".cert-warranty-facts")).toContainText("•••••••567");
  // الرقم الكامل لا يظهر في نص الصفحة ولا في أي مكان من الوثيقة (يبقى في قائمة حساب العميل المطوية في الرأس)
  expect(await customer.locator("body").innerText()).not.toContain(PHONE);
  expect(await customer.locator("main#main").innerHTML()).not.toContain(PHONE);
  // رمز QR ورابط التحقق نصاً
  await expect(doc.getByRole("img", { name: "رمز QR للتحقق من الوثيقة" })).toBeVisible();
  await expect(doc.locator(".cert-link")).toContainText(`/verify/${stored[0].token}`);
  // لا سعر ولا عملة في الوثيقة
  await expect(doc).not.toContainText("ر.س");

  // تنسيق الطباعة: الوثيقة وحدها بلا أشرطة
  await customer.emulateMedia({ media: "print" });
  await expect(doc).toBeVisible();
  for (const chrome of [".topbar", ".back-row", ".actionbar", ".site-header", ".demo-wrap", ".doc-hint"]) await expect(customer.locator(chrome).first()).toBeHidden();
  await customer.emulateMedia({ media: "screen" });

  // رابط التحقق في نفس المتصفح: «صحيحة» بنفس الرقم، بلا صور ولا رقم كامل
  await expect(customer.getByRole("button", { name: "حمّل PDF" })).toBeVisible();
  await customer.getByRole("link", { name: "صفحة التحقق" }).click();
  await customer.waitForURL(/\/verify\/[0-9a-f]{32}$/);
  await expect(customer.getByRole("heading", { level: 1, name: "وثيقة صحيحة" })).toBeVisible();
  const verify = customer.locator("main#main");
  await expect(verify).toContainText(number);
  await expect(verify).toContainText("عرض تجريبي");
  await expect(verify).toContainText("هيونداي");
  await expect(verify).toContainText("•••••••567");
  await expect(verify.getByRole("heading", { name: "حالة الضمان اليوم" })).toBeVisible();
  await expect(verify.getByText("صور قبل وبعد")).toHaveCount(0);
  await expect(verify.locator("table")).toHaveCount(0);
  expect(await customer.locator("body").innerText()).not.toContain(PHONE);
  expect(await verify.innerHTML()).not.toContain(PHONE);

  // رمز غير موجود: «غير موجودة» — ومن الخادم نفسه، فيقرؤها الزائر بلا JavaScript
  await customer.goto("/verify/not-a-real-token");
  await expect(customer.getByRole("heading", { level: 1, name: "الوثيقة غير موجودة" })).toBeVisible();
  const missing = await context.request.get("/verify/not-a-real-token");
  const missingHtml = await missing.text();
  expect(missingHtml).toMatch(/<h1[^>]*>الوثيقة غير موجودة<\/h1>/);
  expect(missingHtml).not.toContain("وثيقة صحيحة");
  expect(missingHtml).toMatch(/<meta name="robots" content="[^"]*noindex/);

  // وثيقة المثال من الجدول: صحيحة من الخادم، بقطعها وجودتها وضمان كل بند
  const sampleHtml = await (await context.request.get("/verify/sample")).text();
  expect(sampleHtml).toMatch(/<h1[^>]*>وثيقة صحيحة<\/h1>/);
  expect(sampleHtml).not.toContain("الوثيقة غير موجودة");
  await customer.goto("/verify/sample");
  await expect(customer.getByRole("heading", { level: 1, name: "وثيقة صحيحة" })).toBeVisible();
  const sample = customer.locator("main#main");
  await expect(sample).toContainText("TD-K-SAMPLE");
  await expect(sample).toContainText("جودة وكالة");
  await expect(sample).toContainText("مدة الضمان تتحدد مع تأكيد السعر");
  await expect(sample).toContainText("•••••••123");
  await expect(sample).not.toContainText("عرض تجريبي");

  // كراجي: الوثيقة تحت السيارة التي حُجز بها، ورابطها يفتح وثيقة الطلب
  await customer.goto("/garage");
  const car = customer.locator(".garage-item").filter({ hasText: "هيونداي أكسنت" });
  await expect(car.getByRole("heading", { name: "وثائق الصيانة" })).toBeVisible();
  const entry = car.locator(".garage-doc");
  await expect(entry).toHaveCount(1);
  await expect(entry).toContainText(number);
  await expect(entry).toContainText("ميزان أذرعة بالكمبيوتر");
  await entry.click();
  await customer.waitForURL(/\/orders\/[^/]+\/document$/);
  await expect(customer.locator("article.cert .cert-meta")).toContainText(number);

  // غير صاحب الطلب: بعد الخروج لا تُعرض الوثيقة، ورسالة واضحة بطريق الدخول
  await customer.evaluate(() => localStorage.removeItem("td-demo-user"));
  await customer.reload();
  await expect(customer.getByRole("heading", { level: 1, name: "سجّل دخولك أول" })).toBeVisible();
  await expect(customer.locator("article.cert")).toHaveCount(0);
  await context.close();
});
