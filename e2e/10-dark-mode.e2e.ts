import { expect, test, type BrowserContext } from "@playwright/test";
import { typeCode } from "./helpers";

const PAGES = ["/", "/keys", "/booking", "/parts", "/parts?system=electrical", "/parts/front_arm", "/parts#dg-z4", "/symptoms", "/tow", "/garage", "/orders", "/about", "/support", "/login", "/packages/landcruiser-2008-2015", "/warranty", "/admin"];

/** عميل داخل وعنده طلب «تحت المراجعة» — حتى يظهر بلوك الطلب النشط والعدّاد */
async function seedActiveRequest(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const now = new Date().toISOString();
    const request = {
      id: "r-1",
      code: "TD-89950",
      kind: "keys",
      stage: "requested",
      customer_name: "سعد",
      customer_phone: "0551234567",
      vehicle_id: null,
      vehicle_slug: null,
      vehicle_label: "تويوتا كامري 2018",
      service_key: "keys",
      service_label: "طقم مفاتيح بصمة",
      slot_date: null,
      slot_time: null,
      notes: "",
      details: [],
      approved_date: null,
      approved_time: null,
      amount: null,
      payment_type: null,
      payment_confirmation: null,
      promise_days_min: null,
      promise_days_max: null,
      created_at: now,
      updated_at: now,
      approved_at: null,
      paid_at: null,
      delivered_at: null,
      cancelled_at: null,
      cancel_reason: null,
      history: [{ stage: "requested", at: now, by: "customer" }],
    };
    try {
      localStorage.setItem("td-demo-user", JSON.stringify({ name: "سعد", phone: "0551234567", signed_in_at: now }));
      localStorage.setItem("td-demo-requests", JSON.stringify([request]));
    } catch {
      // التخزين غير متاح
    }
  });
}

test("الليلي «ب» في الرئيسية: الأرضية والسلك والدائرة المطبوعة وصفوف الخدمات، والفاتح بدونها", async ({ browser }) => {
  const dark = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  await seedActiveRequest(dark);
  const page = await dark.newPage();
  await page.goto("/");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(15, 24, 34)");

  // سلك الصفحة ظاهر، ومركزه 23px من حافة الشاشة اليمنى
  const bolt = page.locator(".hero-sheet-in > .wire-bolt");
  await expect(bolt).toBeVisible();
  const box = await bolt.boundingBox();
  expect(Math.round(390 - (box!.x + box!.width / 2))).toBe(23);
  await expect(page.locator(".site-footer .wire-ground")).toBeVisible();

  // الطلب النشط: حد كهرماني، وعدّاد كهرماني 44px، والدائرة المطبوعة بدل المسار المستقيم
  const run = page.locator(".run.is-live");
  await expect(run).toBeVisible();
  await expect(run.locator(".cd-digits")).toHaveCSS("color", "rgb(242, 179, 60)");
  await expect(run.locator(".cd-digits")).toHaveCSS("font-size", "44px");
  await expect(run.locator(".circuit")).toBeVisible();
  await expect(run.locator(".road")).toBeHidden();
  await expect(run.locator(".cd-bar")).toBeHidden();

  // الخدمات عمود واحد بصفوف
  const xs = await page.locator(".svc-board > li").evaluateAll((items) => [...new Set(items.map((li) => Math.round(li.getBoundingClientRect().x)))]);
  expect(xs).toHaveLength(1);
  await expect(page.locator(".svc-go-chev").first()).toBeVisible();
  await expect(page.locator(".svc-go-diag").first()).toBeHidden();
  await dark.close();

  // الفاتح: لا سلك ولا دائرة، والخدمات عمودان
  const light = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
  await seedActiveRequest(light);
  const lightPage = await light.newPage();
  await lightPage.goto("/");
  await expect(lightPage.locator(".run.is-live .road")).toBeVisible();
  await expect(lightPage.locator(".run.is-live .circuit")).toBeHidden();
  await expect(lightPage.locator(".wire-node").first()).toBeHidden();
  const lightXs = await lightPage.locator(".svc-board > li").evaluateAll((items) => [...new Set(items.map((li) => Math.round(li.getBoundingClientRect().x)))]);
  expect(lightXs).toHaveLength(2);
  await light.close();
});

test("الدخول الليلي: خط الدائرة يتلوّن مع كل رقم، وعقدة الصاعقة تضيء عند اكتمال الكود", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto("/login?next=/orders");
  await page.getByLabel("الاسم").fill("سعد");
  await page.getByLabel("رقم الجوال").fill("0551234567");
  await page.getByRole("button", { name: "أرسل كود التحقق" }).click();

  const wire = page.locator(".otp-wire-on");
  await expect(wire).toBeVisible();
  const widthAt = async () => Math.round((await wire.boundingBox())!.width);
  const empty = await widthAt();
  await page.getByRole("textbox", { name: "الرقم الأول" }).click();
  await page.keyboard.type("00");
  await expect.poll(widthAt).toBeGreaterThan(empty + 100);
  const cell = page.getByRole("textbox", { name: "الرقم الأول" });
  await expect(cell).toHaveCSS("color", "rgb(242, 179, 60)");

  await page.keyboard.type("00");
  await expect(page.locator(".otp-wrap.is-ok .otp-node-end")).toHaveCSS("background-color", "rgb(242, 179, 60)");
  await page.waitForURL("**/orders");
  await context.close();
});

test("لون شريط المتصفح يتبع زر الوضع الليلي لا إعداد الجهاز", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
  const page = await context.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "الوضع الداكن" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("meta#td-theme-color")).toHaveAttribute("content", "#0f1822");
  // أول وسم theme-color في الصفحة هو وسم الاختيار، فيغلب وسمَي إعداد الجهاز
  expect(await page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.id)).toBe("td-theme-color");

  await page.reload();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(15, 24, 34)");
  await expect(page.locator("meta#td-theme-color")).toHaveAttribute("content", "#0f1822");
  await context.close();
});

for (const width of [390, 1180]) {
  test(`الليلي على ${width}: كل الصفحات بلا تمرير أفقي`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: "dark" });
    await seedActiveRequest(context);
    const page = await context.newPage();
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState("load");
      const overflow = await page.evaluate(() => {
        window.scrollTo(500, 0);
        const scrolled = window.scrollX;
        window.scrollTo(0, 0);
        return { scrolled, extra: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      expect(overflow, path).toEqual({ scrolled: 0, extra: 0 });
    }
    await context.close();
  });
}

test("الدخول الليلي: الكود الخطأ يتفرّغ برسالته، ثم الصحيح يدخل", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto("/login?next=/garage");
  await page.getByLabel("الاسم").fill("سعد");
  await page.getByLabel("رقم الجوال").fill("0551234567");
  await page.getByRole("button", { name: "أرسل كود التحقق" }).click();
  await typeCode(page, page, "1234");
  await expect(page.locator(".login-card").getByRole("alert")).toContainText("الكود غير صحيح");
  await expect(page.getByRole("textbox", { name: "الرقم الأول" })).toHaveValue("");
  await typeCode(page, page, "0000");
  await page.waitForURL("**/garage");
  await context.close();
});
