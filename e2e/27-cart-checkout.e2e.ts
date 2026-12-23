import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { chooseOption, pickListVehicle, typeCode } from "./helpers";

/**
 * السلة وإتمام الطلب على القاعدة المحلية وبياناتها (برومت v3.0 §4.2 إلى §4.4): الدينمو بسعر عام وسعر
 * لجيل لاندكروزر J200، والشمعة بسعر عام وكرتون 70×40×35، وجازان مفعّلة، والبطارية تُسلَّم في المركز فقط.
 * رقم الاختبار 0500000005 بالكود 123456. السلة تُزرع على الجهاز (td-cart) فلا يتوقف الاختبار على منتقي السيارة.
 */
const J200 = { vehicle_slug: "toyota-land-cruiser", generation_id: "toyota-land-cruiser-j200", label: "تويوتا لاندكروزر 2008-2021" };
const CAMRY = { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "تويوتا كامري 2017-2024" };
const PHONE = "0500000005";
const CODE = "123456";
const VIN = "JTMHV05J604123456";

type Seed = { item_ref: string; name: string; vehicle: typeof J200 | typeof CAMRY; quantity?: number };

async function seedCart(context: BrowserContext, items: Seed[]): Promise<void> {
  const lines = items.map((i) => ({ item_type: "part", item_ref: i.item_ref, grade: "agency", quantity: i.quantity ?? 1, vehicle: i.vehicle, name: i.name, grade_name: "وكالة" }));
  await context.addInitScript((value) => {
    if (!window.localStorage.getItem("td-cart")) window.localStorage.setItem("td-cart", value);
  }, JSON.stringify({ owner: null, items: lines, dirty: false }));
}

async function loginInCheckout(page: Page): Promise<void> {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("الاسم").fill("سعد الجازاني");
  await dialog.getByLabel("رقم الجوال").fill(PHONE);
  await dialog.getByRole("button", { name: "أرسل كود التحقق" }).click();
  await typeCode(dialog, page, CODE);
  await expect(dialog).toBeHidden();
}

async function fillJazanDelivery(page: Page): Promise<void> {
  await chooseOption(page, "توصيل لمدينتك");
  await page.getByRole("textbox", { name: "مدينتك" }).fill("جازان");
  await page.getByRole("button", { name: /^جازان/ }).click();
  await page.getByLabel("اسم المستلم").fill("سعد الجازاني");
  await page.getByLabel("جوال المستلم").fill("0551234567");
  await page.getByLabel("الحي").fill("الصفا");
  await page.getByLabel("العنوان المختصر").fill("jzna1234");
  await page.getByLabel("رقم الهيكل (17 خانة)").fill(VIN);
}

test("سلة لجازان: قطعتان، المجموع ورسوم الشحن رقم واحد والإجمالي، وإرسال الطلب بالموافقة", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await seedCart(context, [
    { item_ref: "alternator", name: "دينمو", vehicle: J200 },
    { item_ref: "headlamp", name: "شمعة أمامية", vehicle: J200 },
  ]);
  const page = await context.newPage();

  await page.goto("/cart");
  await expect(page.getByRole("heading", { level: 1, name: "السلة" })).toBeVisible();
  // سعر الجيل المخصص للدينمو (1,200) والعام للشمعة (450) والمجموع 1,650
  await expect(page.locator(".cart-line", { hasText: "دينمو" })).toContainText("1,200");
  await expect(page.locator(".cart-line", { hasText: "شمعة" })).toContainText("450");
  await expect(page.locator(".cart-summary")).toContainText("1,650");
  await page.getByRole("link", { name: "أتمم الطلب" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "إتمام الطلب" })).toBeVisible();
  await fillJazanDelivery(page);
  const summary = page.locator(".co-summary");
  await expect(summary).toContainText("رسوم الشحن");
  await expect(summary).toContainText("80");
  await expect(summary).toContainText("1,730");
  await expect(summary).toContainText("الرسوم حسب المدينة وحجم الكرتون");
  // الاسم القديم للوزن لا يظهر للعميل
  await expect(page.locator("body")).not.toContainText("الوزن المحتسب");

  // موافقة الرسائل إلزامية، والتسويق خانة منفصلة غير محددة
  await expect(page.getByLabel(/أبغى توصلني عروض/)).not.toBeChecked();
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "وافق على رسائل الطلب" }).first()).toBeVisible();
  await page.getByLabel(/أوافق توصلني رسائل طلبي/).check();
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await loginInCheckout(page);

  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  await expect(page.locator(".sent-meta")).toContainText("TD-");
  // الطلب خرج من السلة
  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: "سلتك فاضية" })).toBeVisible();
  await context.close();
});

test("شمعة لجازان: الرسوم من حجم الكرتون (شريحة 20 كجم) لا من وزنها الفعلي", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await seedCart(context, [{ item_ref: "headlamp", name: "شمعة أمامية", vehicle: CAMRY }]);
  const page = await context.newPage();
  await page.goto("/checkout");
  await chooseOption(page, "توصيل لمدينتك");
  await page.getByRole("textbox", { name: "مدينتك" }).fill("جازان");
  await page.getByRole("button", { name: /^جازان/ }).click();
  const summary = page.locator(".co-summary");
  // 450 + 60 = 510
  await expect(summary).toContainText("60");
  await expect(summary).toContainText("510");
  await context.close();
});

test("بطارية مع التوصيل: التوصيل معطّل بسببه، والتركيب والاستلام متاحان", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await seedCart(context, [
    { item_ref: "battery", name: "بطارية", vehicle: CAMRY },
    { item_ref: "headlamp", name: "شمعة أمامية", vehicle: CAMRY },
  ]);
  const page = await context.newPage();
  await page.goto("/checkout");
  const ship = page.getByRole("radio", { name: /توصيل لمدينتك/ });
  await expect(ship).toBeDisabled();
  await expect(page.locator(".choice-opt.is-disabled")).toContainText("تُسلَّم في المركز فقط");
  await expect(page.getByRole("radio", { name: /تركيب في المركز بموعد/ })).toBeEnabled();
  await expect(page.getByRole("radio", { name: /^استلام من المركز/ })).toBeEnabled();
  await context.close();
});

test("إرسال مكرر: ضغطتان سريعتان على «أرسل الطلب» طلب واحد", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1180, height: 900 } });
  await seedCart(context, [{ item_ref: "headlamp", name: "شمعة أمامية", vehicle: CAMRY }]);
  const page = await context.newPage();
  await page.goto("/checkout");
  await chooseOption(page, "استلام من المركز");
  await page.getByLabel(/أوافق توصلني رسائل طلبي/).check();
  const send = page.getByRole("button", { name: "أرسل الطلب" });
  await send.dblclick();
  await loginInCheckout(page);
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  const code = (await page.locator(".sent-meta .t-data").first().textContent())?.trim() ?? "";
  expect(code).toMatch(/^TD-/);
  // «طلباتي» فيها الرمز مرة واحدة فقط
  await page.goto("/orders");
  await expect(page.getByText(code, { exact: true })).toHaveCount(1);
  await context.close();
});

test("صفحة القطعة: قبل اختيار السيارة «اختر سيارتك لعرض السعر»، وبعدها يظهر السعر ويُضاف للسلة بعدّاد", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/parts/headlamp");
  await expect(page.locator(".grade-price").first()).toContainText("اختر سيارتك لعرض السعر");
  await pickListVehicle(page, "تويوتا", "كامري", "2017-2024");
  await expect(page.locator(".grade-price").first()).toContainText("450");
  await page.getByRole("button", { name: "زد الكمية" }).click();
  await page.getByRole("button", { name: "أضف للسلة" }).click();
  await expect(page.getByRole("link", { name: "افتح السلة" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^السلة، فيها قطعتان/ }).first()).toBeVisible();
  await context.close();
});

test("التسعير لجهة العميل: دينمو الوكالة سعره العام 850 لكامري، وتخصيص جيل لاندكروزر J200 1,200، والرجوع للعام", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/parts/alternator");
  const price = page.locator(".grade-price").first();
  await expect(price).toContainText("اختر سيارتك لعرض السعر");
  await pickListVehicle(page, "تويوتا", "كامري", "2017-2024");
  await expect(price).toContainText("850");
  await expect(price).not.toContainText("1,200");
  await page.getByRole("button", { name: /^تغيير السيارة/ }).click();
  // يفتح المنتقي على الجيل، ومنه «غيّر الموديل» ثم الموديل الجديد وجيله
  const field = page.locator(".vehicle-field");
  await field.getByRole("button", { name: "غيّر الموديل: كامري" }).click();
  await field.getByRole("button", { name: "لاندكروزر", exact: true }).click();
  await field.getByRole("button", { name: "حتى 2021", exact: true }).click();
  await expect(price).toContainText("1,200");
  await expect(price).not.toContainText("850");
  await context.close();
});
