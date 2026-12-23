import { expect, test, type Page } from "@playwright/test";
import { loginStaff, expectUnavailable } from "./admin-helpers";
import { loginLocal } from "./flows-helpers";

/**
 * العملاء والمستخدمون (docs/brief-v3.0.md §5.7 و§5.9، ومعيارا القبول «المستخدمون» و«الصلاحيات»):
 * - القائد ينشئ مشرفاً بكلمة مرور مؤقتة تظهر مرة واحدة، وأول دخول له يطلب تغييرها، وسجل النشاط يعرض أفعاله،
 *   و«أخرجه من كل الأجهزة» يخرجه فعلاً، ثم القائد يفرض عليه تطبيق التحقق.
 * - مصفوفة الصلاحيات تُظهر غير القابلة للمنح مقفلة «للقائد وحده».
 * - جوال العميل مخفي جزئياً لـsupervisor2 (بلا رؤية الجوال كاملاً) وكامل لـsupervisor، ولا يخرج مخفياً من المصدر.
 * بيانات الاختبار المحلية (src/lib/db/local/fixtures.ts): العميل 0500000002 بالكود 123456.
 * المسارات بالبادئة /admin (السطح both محلياً).
 */

const NEW_PASSWORD = "Fresh-Pass-2026x";

async function openUsers(page: Page): Promise<void> {
  await loginStaff(page, "leader", { next: "/admin/users" });
  await expect(page.locator("main#main h1")).toContainText("المستخدمون");
}

test("القائد ينشئ مشرفاً: كلمة مؤقتة تظهر مرة واحدة، وأول دخول يطلب تغييرها، وإخراجه من كل الأجهزة يخرجه، وفرض تطبيق التحقق، والسجل يعرض الأفعال", async ({ browser }) => {
  const username = `e2e.sup${Date.now().toString(36)}`;
  const leaderCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const leader = await leaderCtx.newPage();
  await openUsers(leader);

  // إنشاء مشرف بصلاحيتين
  await leader.getByRole("button", { name: "أضف مشرفاً" }).click();
  const dialog = leader.getByRole("dialog", { name: "أضف مشرفاً" });
  await dialog.getByLabel("اسم المستخدم").fill(username);
  await dialog.getByLabel("الاسم", { exact: true }).fill("مشرف اختبار الأشخاص");
  await dialog.getByRole("checkbox", { name: "الاعتماد" }).check();
  await dialog.getByRole("checkbox", { name: "التقارير" }).check();
  await dialog.getByRole("button", { name: "أنشئ الحساب وولّد كلمة المرور" }).click();

  const temp = leader.getByTestId("temp-password");
  await expect(temp).toBeVisible();
  const tempPassword = (await temp.textContent())?.trim() ?? "";
  expect(tempPassword.length).toBeGreaterThanOrEqual(12);
  await leader.getByRole("button", { name: "سلّمتها، أخفِها" }).click();
  await expect(temp).toHaveCount(0);
  // لا تعود بعد إعادة التحميل
  await leader.reload();
  await expect(leader.getByTestId("temp-password")).toHaveCount(0);
  await expect(leader.getByRole("link", { name: /مشرف اختبار الأشخاص/ })).toBeVisible();

  // أول دخول: يطلب تغيير كلمة المرور ثم يفتح اللوحة بصلاحياته فقط
  const supCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const sup = await supCtx.newPage();
  await sup.goto("/admin/login?next=%2Fadmin");
  await sup.getByLabel("اسم المستخدم").fill(username);
  await sup.getByLabel("كلمة المرور").fill(tempPassword);
  await sup.getByRole("button", { name: /دخول اللوحة/ }).click();
  await sup.waitForURL((url) => url.pathname === "/admin/password");
  await sup.getByLabel("كلمة المرور الجديدة").fill(NEW_PASSWORD);
  await sup.getByLabel("أكّد كلمة المرور").fill(NEW_PASSWORD);
  await sup.getByRole("button", { name: /احفظ كلمة المرور وكمّل/ }).click();
  await sup.waitForURL((url) => url.pathname === "/admin");
  await expect(sup.getByRole("navigation", { name: "أقسام لوحة التحكم" }).getByRole("link", { name: "العملاء" })).toBeVisible();
  await expect(sup.getByRole("navigation", { name: "أقسام لوحة التحكم" }).getByRole("link", { name: "المستخدمون" })).toHaveCount(0);
  await expectUnavailable(sup, "/admin/users");

  // صفحة الموظف: المصفوفة بالقابل للمنح، وغير القابل مقفل «للقائد وحده»
  await leader.getByRole("link", { name: /مشرف اختبار الأشخاص/ }).click();
  await expect(leader.locator("main#main h1")).toContainText("مشرف اختبار الأشخاص");
  const matrix = leader.getByRole("group", { name: "الصلاحيات الممنوحة" });
  await expect(matrix.getByRole("checkbox", { name: "الاعتماد" })).toBeChecked();
  await expect(matrix.getByRole("checkbox", { name: "التقارير" })).toBeChecked();
  await expect(matrix.getByRole("checkbox", { name: "الاسترداد" })).not.toBeChecked();
  const locked = leader.getByRole("list", { name: "صلاحيات للقائد وحده" });
  for (const name of ["الأسعار", "التكاليف", "الرسوم", "المستخدمون", "الإعدادات"]) await expect(locked).toContainText(name);
  await matrix.getByRole("checkbox", { name: "الشحن" }).check();
  await leader.getByRole("button", { name: "احفظ الصلاحيات" }).click();
  await expect(leader.getByText("انحفظت الصلاحيات وسرت فوراً")).toBeVisible();

  // أخرجه من كل الأجهزة: جلسته تنتهي
  await leader.getByRole("button", { name: "أخرجه من كل الأجهزة" }).click();
  const confirm = leader.getByRole("dialog");
  await confirm.getByRole("checkbox", { name: /فهمت/ }).check();
  await confirm.getByRole("button", { name: "أخرجه من كل الأجهزة" }).click();
  await expect(leader.getByText(/خرج .* من كل الأجهزة/)).toBeVisible();
  await sup.goto("/admin/orders");
  await expect(sup).toHaveURL(/\/admin\/login/);

  // فرض تطبيق التحقق
  await leader.getByRole("button", { name: "افرض تطبيق التحقق" }).click();
  await leader.getByRole("dialog").getByRole("button", { name: "افرض تطبيق التحقق" }).click();
  await expect(leader.getByText("تطبيق التحقق مفروض").first()).toBeVisible();

  // سجل النشاط يعرض أفعال القائد: إنشاء الموظف ومنح الصلاحيات
  await leader.goto("/admin/users/activity");
  const log = leader.getByRole("table", { name: "سجل النشاط" });
  await expect(log).toContainText("إنشاء موظف");
  await expect(log).toContainText("منح صلاحية");
  await expect(log).toContainText("القائد (اختبار)");
  // فلتر الموظف والنوع
  await leader.getByLabel("النوع").selectOption({ label: "صلاحيات موظف" });
  await leader.getByRole("button", { name: "طبّق الفلاتر" }).click();
  await expect(leader).toHaveURL(/entity=staff_permissions/);
  await expect(log).not.toContainText("إنشاء موظف");
  // فتح السطر يعرض قبل وبعد
  await log.getByRole("button", { name: /تفاصيل/ }).first().click();
  await expect(leader.getByRole("table", { name: "القيم قبل وبعد" }).first()).toBeVisible();

  // التصدير: CSV بعلامة BOM
  const csvResponse = await leader.request.get("/admin/users/activity/export?entity=staff_permissions");
  expect(csvResponse.status()).toBe(200);
  expect(csvResponse.headers()["content-type"]).toContain("text/csv");
  const body = await csvResponse.body();
  expect([...body.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(body.toString("utf8")).toContain("منح صلاحية");

  // الأداء
  await leader.goto("/admin/users/performance");
  await expect(leader.getByRole("table", { name: "أداء المشرفين" })).toBeVisible();

  await leaderCtx.close();
  await supCtx.close();
});

test("المندوب يدخل بكلمته المؤقتة ويغيّرها، ويرى «اليوم» وحدها بلا طلبات ولا عملاء", async ({ browser }) => {
  const username = `e2e.agent${Date.now().toString(36)}`;
  const leaderCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const leader = await leaderCtx.newPage();
  await openUsers(leader);
  await leader.getByRole("button", { name: "أضف مشرفاً" }).click();
  const dialog = leader.getByRole("dialog", { name: "أضف مشرفاً" });
  await dialog.getByLabel("اسم المستخدم").fill(username);
  await dialog.getByLabel("الاسم", { exact: true }).fill("مندوب اختبار");
  await dialog.getByLabel("الدور").selectOption("agent");
  // الصلاحيات للمشرفين: خاناتها تختفي للمندوب
  await expect(dialog.getByRole("checkbox", { name: "الاعتماد" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "أنشئ الحساب وولّد كلمة المرور" }).click();
  const temp = leader.getByTestId("temp-password");
  await expect(temp).toBeVisible();
  const tempPassword = (await temp.textContent())?.trim() ?? "";
  await leader.getByRole("button", { name: "سلّمتها، أخفِها" }).click();
  await leaderCtx.close();

  const agentCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const agent = await agentCtx.newPage();
  await agent.goto("/admin/login?next=%2Fadmin%2Forders");
  await agent.getByLabel("اسم المستخدم").fill(username);
  await agent.getByLabel("كلمة المرور").fill(tempPassword);
  await agent.getByRole("button", { name: /دخول اللوحة/ }).click();
  await agent.waitForURL((url) => url.pathname === "/admin/password");
  // قبل تغيير كلمة المرور لا يفتح شيئاً من اللوحة
  await agent.goto("/admin");
  await agent.waitForURL((url) => url.pathname === "/admin/password");
  await agent.getByLabel("كلمة المرور الجديدة").fill(NEW_PASSWORD);
  await agent.getByLabel("أكّد كلمة المرور").fill(NEW_PASSWORD);
  await agent.getByRole("button", { name: /احفظ كلمة المرور وكمّل/ }).click();
  await agent.waitForURL((url) => url.pathname.startsWith("/admin") && url.pathname !== "/admin/password");

  // «اليوم» وحدها، وبلا عدادات ولا طلبات: مهامه تصله في المرحلة القادمة
  await agent.goto("/admin");
  await expect(agent.getByRole("heading", { name: "ما فيه مهام هنا الآن" })).toBeVisible();
  const nav = agent.getByRole("navigation", { name: "أقسام لوحة التحكم" });
  await expect(nav.getByRole("link", { name: "اليوم" })).toBeVisible();
  for (const section of ["الطلبات", "المواعيد", "الشحن", "العملاء", "الأسعار", "الكتالوج", "المحتوى", "التقارير", "المستخدمون", "الإعدادات"]) {
    await expect(nav.getByRole("link", { name: section }), section).toHaveCount(0);
  }
  for (const path of ["/admin/orders", "/admin/customers", "/admin/appointments", "/admin/shipping", "/admin/prices", "/admin/users"]) {
    await expectUnavailable(agent, path);
  }
  await agentCtx.close();
});

test("لا يفتح غير القائد سجل النشاط ولا تصديره", async ({ page }) => {
  await loginStaff(page, "supervisor");
  await expectUnavailable(page, "/admin/users/activity");
  const exported = await page.request.get("/admin/users/activity/export");
  expect(exported.status()).toBe(404);
});

test("جوال العميل: كامل لـsupervisor، ومخفي جزئياً لـsupervisor2 من المصدر لا بالإخفاء في الواجهة", async ({ browser }) => {
  // يُنشئ صف العميل بدخوله من الموقع
  const customerCtx = await browser.newContext();
  const customerPage = await customerCtx.newPage();
  await loginLocal(customerPage, "0500000002", "عميل اختبار الأشخاص");
  await customerCtx.close();

  const fullCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const full = await fullCtx.newPage();
  await loginStaff(full, "supervisor", { next: "/admin/customers" });
  await full.getByRole("searchbox", { name: "ابحث عن عميل" }).fill("0500000002");
  await full.getByRole("button", { name: "ابحث", exact: true }).click();
  await expect(full.getByRole("table", { name: "العملاء" })).toContainText("0500000002");
  await full.getByRole("link", { name: /عميل اختبار الأشخاص/ }).first().click();
  await expect(full.locator("main#main h1")).toContainText("عميل اختبار الأشخاص");
  await expect(full.getByRole("definition").filter({ hasText: "0500000002" }).first()).toBeVisible();

  // ملاحظة داخلية
  await full.getByLabel("ملاحظة داخلية").fill("يفضّل الاتصال بعد العصر");
  await full.getByRole("button", { name: "احفظ الملاحظة" }).click();
  await expect(full.getByRole("list", { name: "الملاحظات الداخلية" })).toContainText("يفضّل الاتصال بعد العصر");

  // حظر بسبب وبتأكيد، ثم فكّه
  await full.getByLabel("سبب الحظر").fill("طلبات وهمية");
  await full.getByRole("button", { name: "احظر العميل" }).click();
  const dialog = full.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: /فهمت/ }).check();
  await dialog.getByRole("button", { name: "احظر العميل" }).click();
  await expect(full.getByText("محظور").first()).toBeVisible();
  await full.getByRole("button", { name: "فكّ الحظر" }).click();
  await full.getByRole("dialog").getByRole("button", { name: "فكّ الحظر" }).click();
  await expect(full.getByRole("button", { name: "احظر العميل" })).toBeVisible();
  await fullCtx.close();

  const maskedCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const masked = await maskedCtx.newPage();
  await loginStaff(masked, "supervisor2", { next: `/admin/customers?q=${encodeURIComponent("اختبار الأشخاص")}` });
  const table = masked.getByRole("table", { name: "العملاء" });
  await expect(table).toContainText("•");
  await expect(table).not.toContainText("0500000002");
  await expect(table).toContainText("002");
  // الرقم الكامل ما وصل المتصفح أصلاً: لا في HTML الصفحة ولا في ملف العميل
  const html = await masked.content();
  expect(html).not.toContain("0500000002");
  await masked.getByRole("link", { name: /عميل اختبار الأشخاص/ }).first().click();
  expect(await masked.content()).not.toContain("0500000002");
  await expect(masked.getByText("الجوال مخفي جزئياً").first()).toBeVisible();
  await maskedCtx.close();
});
