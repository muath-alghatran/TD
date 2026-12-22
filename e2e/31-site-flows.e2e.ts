import { expect, test } from "@playwright/test";
import { loginLocal, REPLY_DUE_PATTERN } from "./flows-helpers";
import { pickListVehicle, stubWhatsApp } from "./helpers";

test("الرئيسية: «المركز الآن» ثم «زرنا في المركز» ثم «ماذا تحتاج اليوم؟»، و«طلباتي» مخفية للزائر، ورابط نموذج الوثيقة", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  // الترتيب من فوق لتحت
  const sections = page.locator("main.home > section, main.home > div.home-pair");
  const labels = await sections.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") ?? el.getAttribute("aria-labelledby") ?? el.className));
  const at = (needle: string) => labels.findIndex((l) => l.includes(needle));
  expect(at("centre-now-title")).toBeGreaterThan(-1);
  expect(at("زرنا في المركز")).toBe(at("centre-now-title") + 1);
  expect(at("services-title")).toBe(at("زرنا في المركز") + 1);
  expect(at("home-pair")).toBeGreaterThan(at("services-title"));

  // «المركز الآن»: الحالة وأقرب موعد بعد الحساب، والبطاقة بارتفاع محجوز
  const now = page.locator(".centre-now");
  await expect(now.locator(".centre-now-status")).toHaveText(/^(مفتوح الآن حتى|مغلق الحين)/);
  await expect(now.locator(".centre-now-slot")).toContainText("أقرب موعد متاح");
  await expect(now.getByRole("link", { name: "احجز موعد" })).toHaveAttribute("href", "/booking");

  // «طلباتي» لمن عنده طلب فقط: الزائر لا يراها
  await expect(page.locator(".orders-strip")).toBeHidden();

  // نموذج وثيقة الصيانة في وعودنا
  await page.locator(".promise-grid").getByRole("link", { name: "نموذج وثيقة الصيانة" }).click();
  await expect(page).toHaveURL(/\/certificate\/sample$/);
});

test("بعد الإرسال: الرئيسية تعرض «طلباتي» والطلب النشط بموعد الرد الفعلي، والنص العام يذكر القاعدة", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await stubWhatsApp(context);
  const page = await context.newPage();
  await loginLocal(page, "0500000008");

  await page.goto("/tow");
  await expect(page.getByRole("heading", { level: 1, name: "طلب سطحة" })).toBeVisible();
  await page.locator('fieldset:has(> legend:text-is("وش صار للسيارة؟")) .choice-opt').first().click();
  await page.getByLabel("الحي أو وصف المكان").fill("حي النقرة");
  await pickListVehicle(page, "تويوتا", "كامري", "2017-2024");
  await expect(page.locator(".memo")).toContainText("نرد خلال 12 ساعة من إرسال طلبك");
  await page.getByRole("button", { name: "أرسل طلب السطحة" }).click();
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  await expect(page.locator(".sent-due-when")).toHaveText(REPLY_DUE_PATTERN);

  await page.goto("/");
  await expect(page.locator(".orders-strip")).toBeVisible();
  await expect(page.locator(".orders-strip .tag")).toContainText("طلب");
  await expect(page.locator(".run.is-live .run-when")).toContainText("نرد قبل");
  await context.close();
});

test("سياسة الشحن: عنوان وعلامة «مسودة» حتى يعتمدها القائد، بلا نص مخترع", async ({ page }) => {
  await page.goto("/shipping-policy");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "سياسة الشحن" })).toBeVisible();
  await expect(page.locator(".policy-draft")).toContainText("مسودة");
  await expect(page.locator(".policy-sec")).toHaveCount(1);
});
