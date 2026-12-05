import { expect, test, type BrowserContext } from "@playwright/test";
import { loginDemo, stubWhatsApp } from "./helpers";

/** سيارة في كراجي قبل فتح الصفحة */
async function seedGarage(context: BrowserContext, vehicles: { id: string; year: number; generationId?: string; generationLabel?: string }[]): Promise<void> {
  await context.addInitScript((rows) => {
    try {
      if (localStorage.getItem("td-garage-guest")) return;
      const garage = rows.map((r) => ({ make: "تويوتا", model: "كامري", trim: "", vin: "", plate: "—", slug: "toyota-camry", savedAt: "2026-12-01T09:00:00.000Z", ...r }));
      localStorage.setItem("td-garage-guest", JSON.stringify(garage));
    } catch {
      // التخزين غير متاح
    }
  }, vehicles);
}

test("متجر المفاتيح يبدأ من سيارة كراجي: سنة التحول تسأل عن الجيل، ثم أطقمه، و«ما أعرف، حددوه لي»", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await stubWhatsApp(context);
  await seedGarage(context, [{ id: "g-2020", year: 2020 }, { id: "g-2017", year: 2017 }]);
  const page = await context.newPage();
  await loginDemo(page);

  // آخر سيارة في كراجي (2017) بين جيلين: الصفحة تبدأ منها مع «تغيير» وتسأل عن الجيل
  await page.goto("/keys");
  await expect(page.locator(".vchip-label")).toHaveText("تويوتا كامري 2017");
  await expect(page.getByRole("button", { name: "تغيير السيارة: تويوتا كامري 2017" })).toBeVisible();
  const generations = page.getByRole("group", { name: "أي جيل سيارتك؟" });
  await expect(generations.getByRole("button")).toHaveCount(3);
  for (const name of ["2011-2017", "2017-2024", "ما أعرف"]) await expect(generations.getByRole("button", { name, exact: true })).toBeVisible();
  await expect(page.locator(".kset-opt")).toHaveCount(0);
  const order = page.getByRole("button", { name: "اطلب الطقم" });
  // الزر aria-disabled لكنه يُضغط ويقول وش الناقص
  await expect(order).toHaveAttribute("aria-disabled", "true");
  await order.click({ force: true });
  await expect(page.locator(".form-error")).toContainText("اختر جيل سيارتك");

  await generations.getByRole("button", { name: "2017-2024" }).click();
  await expect(page.locator(".kset-opt")).toHaveCount(2);
  await page.locator(".kset-unknown").click();
  await expect(page.getByRole("radio", { name: /ما أعرف، حددوه لي/ })).toBeChecked();
  await order.click();
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  await page.getByRole("link", { name: "عرض طلباتي" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "طقم مفاتيح" })).toBeVisible();
  await expect(page.locator(".req-details")).toContainText("ما أعرف، حددوه لي");
  await expect(page.locator(".req-details")).toContainText("برمجة في المركز");

  // سيارة كراجي بسنة داخل جيل واحد: أطقمها مباشرة بلا سؤال
  await page.goto("/keys");
  await page.getByRole("button", { name: /^تغيير السيارة/ }).click();
  await page.getByRole("button", { name: /تويوتا كامري 2020/ }).click();
  await expect(page.getByRole("group", { name: "أي جيل سيارتك؟" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "أطقم تويوتا كامري 2020" })).toBeVisible();
  await expect(page.locator(".kset-opt")).toHaveCount(2);
  await context.close();
});

test("جيل بلا أطقم مسجلة: بطاقة واحدة «نحدد طقم سيارتك ونأكده لك»، والطلب يُرسل عادياً", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  await stubWhatsApp(context);
  const page = await context.newPage();
  await loginDemo(page);
  await page.goto("/keys");

  // سيارة ليست في القائمة: لا جيل معروف
  await page.locator(".vehicle-field").getByRole("button", { name: "سيارتك مو في القائمة؟" }).click();
  await page.getByLabel("اكتب سيارتك").fill("بيجو 3008 2021");
  await page.getByRole("button", { name: "اعتمد هذي السيارة" }).click();
  await expect(page.getByRole("heading", { name: "طقم بيجو 3008 2021" })).toBeVisible();
  const pending = page.locator(".kset-pending");
  await expect(pending).toContainText("نحدد طقم سيارتك ونأكده لك");
  await expect(pending).toContainText("مفتاحان مع البرمجة");
  await expect(pending).toContainText("السعر بعد التأكيد");
  await expect(page.locator(".kset-opt")).toHaveCount(0);

  const order = page.getByRole("button", { name: "اطلب الطقم" });
  await expect(order).toHaveAttribute("aria-disabled", "false");
  await order.click();
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  await page.getByRole("link", { name: "عرض طلباتي" }).click();
  await expect(page.locator(".job-head")).toContainText("بيجو 3008 2021");
  await expect(page.locator(".req-details")).toContainText("نحدده ونأكده لك");

  // اللوحة ترى الطلب بنوعه «مفاتيح» واسم الطقم
  const admin = await context.newPage();
  await admin.goto("/admin");
  await expect(admin.locator(".adm-table")).toContainText("طقم مفاتيح");
  await context.close();
});
