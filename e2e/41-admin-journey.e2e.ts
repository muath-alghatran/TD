import { expect, test, type Browser, type Page } from "@playwright/test";
import { chooseShipDelivery, JAZAN_VIN, loginStaff, PNG } from "./admin-helpers";
import { loginLocal } from "./flows-helpers";
import { typeCode } from "./helpers";

/**
 * المسار الكامل من أوله لآخره (docs/brief-v3.0.md §8: «سلة لجازان» و«مصدر واحد» و«واتساب» و«الانتقالات»
 * و«الشحنة اليدوية» و«الفاتورة»): عميل يطلب قطعتين لجازان من الموقع، والمشرف يعتمد (المبلغ محسوب بلا خانة
 * مبلغ، ومصدر واحد، وشحنة ورسم واحدان في الرسالة)، يفتح الرسالة ثم «أرسلتها»، يؤكد الدفع بمرجع، يطابق،
 * يجهّز، ينشئ الشحنة بصورها ووزنها، يسجّل أحداثها حتى التسليم، يصدر الفاتورة، والعميل يرى رقم التتبع
 * والفاتورة في «طلباتي». اللوحة على الآيباد بالعرض (1180×820) والعميل على الجوال (390).
 */
const PHONE = "0500000001";
const NAME = "سعد الجازاني";
const TRACKING = "JRN-TRK-5521";

const CAMRY = { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "تويوتا كامري 2017-2024" };

async function submitTwoPartsToJazan(browser: Browser): Promise<string> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const line = (item_ref: string, name: string) => ({ item_type: "part", item_ref, grade: "agency", quantity: 1, vehicle: CAMRY, name, grade_name: "وكالة" });
  const cart = { owner: null, dirty: false, items: [line("headlamp", "شمعة أمامية"), line("alternator", "دينمو")] };
  await context.addInitScript((v) => {
    if (!window.localStorage.getItem("td-cart")) window.localStorage.setItem("td-cart", v);
  }, JSON.stringify(cart));
  const page = await context.newPage();
  await page.goto("/checkout");
  await chooseShipDelivery(page);
  await page.getByRole("textbox", { name: "مدينتك" }).fill("جازان");
  await page.getByRole("button", { name: /^جازان/ }).click();
  await page.getByLabel("اسم المستلم").fill(NAME);
  await page.getByLabel("جوال المستلم").fill("0551234567");
  await page.getByLabel("الحي").fill("الصفا");
  await page.getByLabel("العنوان المختصر").fill("jzna1234");
  await page.getByLabel("رقم الهيكل (17 خانة)").fill(JAZAN_VIN);
  await page.getByLabel(/أوافق توصلني رسائل طلبي/).check();
  // رسوم الشحن رقم واحد في الملخص للقطعتين
  await expect(page.getByText("رسوم الشحن")).toHaveCount(1);
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("الاسم").fill(NAME);
  await dialog.getByLabel("رقم الجوال").fill(PHONE);
  await dialog.getByRole("button", { name: "أرسل كود التحقق" }).click();
  await typeCode(dialog, page, "123456");
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  const code = ((await page.locator(".sent-meta").textContent()) ?? "").match(/TD-[A-Z0-9-]+/)?.[0] ?? "";
  expect(code).toMatch(/^TD-/);
  await context.close();
  return code;
}

async function fillBox(page: Page, index: number, weight: string): Promise<void> {
  const section = page.getByRole("region", { name: /كرتون/ }).nth(index);
  await section.getByLabel(/الوزن/).fill(weight);
  const inputs = section.locator('input[type="file"]');
  for (let i = 0; i < 3; i++) await inputs.nth(i).setInputFiles({ name: `p${i}.png`, mimeType: "image/png", buffer: PNG });
  await expect(section.getByText("تم رفع الصورة")).toHaveCount(3);
}

/** وقت محلي لخانة datetime-local قبل الآن بدقائق */
function localMinutesAgo(minutes: number): string {
  const d = new Date(Date.now() - minutes * 60_000);
  const riyadh = new Date(d.getTime() + 3 * 3_600_000);
  return riyadh.toISOString().slice(0, 16);
}

test("المسار الكامل: سلة جازان ← اعتماد ← رسالة ← دفع ← مطابقة ← تجهيز ← شحنة ← أحداث ← تسليم ← فاتورة ← طلباتي", async ({ browser }) => {
  test.setTimeout(240_000);
  const code = await submitTwoPartsToJazan(browser);

  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  await ctx.route("https://wa.me/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "wa" }));
  const admin = await ctx.newPage();
  await loginStaff(admin, "supervisor", { next: `/admin/orders/${code}` });
  await expect(admin.getByRole("heading", { level: 1 })).toContainText(code);

  // 1) الاعتماد: المبلغ محسوب بلا خانة مبلغ، ومصدر واحد للطلب كله
  await admin.getByRole("button", { name: "اعتمد الطلب", exact: true }).click();
  const approve = admin.getByRole("dialog", { name: new RegExp(`اعتمد الطلب ${code}`) });
  await expect(approve.getByLabel(/المبلغ \(ر\.س\)/)).toHaveCount(0);
  await expect(approve.getByLabel("مصدر القطع")).toHaveCount(1);
  await approve.getByRole("button", { name: /^اعتمد الطلب بمبلغ/ }).click();
  await expect(approve).toBeHidden();
  await expect(admin.getByText("معتمد، بانتظار الدفع").first()).toBeVisible();

  // 2) الرسالة: القطعتان وشحنة واحدة ورسم واحد وإجمالي واحد
  const message = admin.getByLabel(/نص الرسالة/);
  await expect(message).toContainText("شمعة أمامية");
  await expect(message).toContainText("دينمو");
  const text = (await message.inputValue().catch(() => null)) ?? (await message.textContent()) ?? "";
  expect(text.match(/رسوم الشحن/g)?.length ?? 0, "رسم شحن واحد في الرسالة").toBe(1);
  expect(text.match(/الإجمالي:/g)?.length ?? 0, "إجمالي واحد").toBe(1);

  // 3) فتح واتساب لا يبدأ المهلة، و«أرسلتها» يبدؤها
  const popup = admin.waitForEvent("popup");
  await admin.getByRole("button", { name: "افتح واتساب للعميل" }).click();
  expect((await popup).url()).toMatch(/^https:\/\/wa\.me\/966500000001\?text=/);
  await expect(admin.getByText(/بدأت مهلة الدفع/)).toHaveCount(0);
  await admin.getByRole("button", { name: /أرسلتها/ }).click();
  await expect(admin.getByText(/بدأت مهلة الدفع/)).toBeVisible();

  // 4) الدفع بمرجع، ثم مطابقة كل قطعة
  await admin.getByRole("button", { name: "أكّد الدفع", exact: true }).click();
  const pay = admin.getByRole("dialog", { name: new RegExp(`أكّد دفع الطلب ${code}`) });
  await pay.getByLabel("رقم المرجع").fill(`JRN-${code}`);
  await pay.getByRole("button", { name: "أكّد الدفع", exact: true }).click();
  await expect(pay).toBeHidden();
  await expect(admin.getByRole("button", { name: "أكّد الدفع", exact: true })).toHaveCount(0);

  const matchButtons = admin.getByRole("button", { name: "احفظ المطابقة" });
  await expect(matchButtons).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    const row = admin.locator("tr", { has: admin.getByRole("button", { name: "احفظ المطابقة" }) }).first();
    await row.getByLabel("رقم القطعة المعتمد").fill(`JRN-PN-${i + 1}`);
    await row.getByRole("button", { name: "احفظ المطابقة" }).click();
    await expect(matchButtons).toHaveCount(1 - i);
  }

  // 5) التجهيز، ثم «اشحن الطلب» يفتح إنشاء الشحنة
  await admin.getByRole("button", { name: "جهّز الطلب", exact: true }).click();
  const prep = admin.getByRole("dialog", { name: new RegExp(`جهّز الطلب ${code}`) });
  await prep.getByRole("button", { name: "ابدأ التجهيز" }).click();
  await expect(prep).toBeHidden();
  await expect(admin.getByRole("button", { name: "جهّز الطلب", exact: true })).toHaveCount(0);
  await admin.getByRole("link", { name: "اشحن الطلب" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "أنشئ الشحنة" })).toBeVisible();

  // 6) الشحنة اليدوية: لا تُحفظ بلا الصور الثلاث والوزن
  const create = admin.getByRole("button", { name: "أنشئ الشحنة" });
  await expect(create).toBeDisabled();
  await admin.getByLabel("رقم التتبع").first().fill(TRACKING);
  await fillBox(admin, 0, "21.5");
  await expect(create).toBeEnabled();
  await create.click();
  await admin.waitForURL(/\/admin\/shipping\/[0-9a-f-]{36}$/);
  await expect(admin.getByText("بانتظار استلام الناقل")).toBeVisible();

  // 7) أحداث الشحنة حتى التسليم
  async function record(status: string, minutesAgo: number): Promise<void> {
    await admin.getByLabel("الحالة الجديدة").selectOption({ label: status });
    await admin.getByLabel("وقت الحدث عند الناقل").fill(localMinutesAgo(minutesAgo));
    await admin.getByRole("button", { name: "سجّل الحدث" }).click();
    const dialog = admin.getByRole("dialog");
    await dialog.getByRole("button", { name: "سجّل الحدث" }).click();
    await expect(dialog).toBeHidden();
    await expect(admin.locator(".adm-detail-status")).toContainText(status);
  }
  await record("استلمها الناقل", 240);
  await record("في الطريق", 180);
  await record("خرجت للتوصيل", 90);
  await record("سُلّمت", 30);

  // 8) الطلب صار «تم التسليم»، وتصدر الفاتورة
  await admin.goto(`/admin/orders/${code}`);
  await expect(admin.getByText("تم التسليم").first()).toBeVisible();
  await admin.getByRole("button", { name: "أصدر الفاتورة", exact: true }).click();
  const invoice = admin.getByRole("dialog", { name: new RegExp(`أصدر فاتورة الطلب ${code}`) });
  await invoice.getByRole("button", { name: "أصدر الفاتورة", exact: true }).click();
  await expect(invoice).toBeHidden();
  await expect(admin.getByRole("button", { name: "أصدر الفاتورة", exact: true })).toHaveCount(0);
  await ctx.close();

  // 9) العميل يرى رقم التتبع والفاتورة في «طلباتي»
  const customerCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const customer = await customerCtx.newPage();
  await loginLocal(customer, PHONE, NAME);
  await customer.goto("/orders");
  await customer.getByRole("link", { name: new RegExp(code) }).first().click();
  await expect(customer.locator("main")).toContainText(TRACKING);
  const invoiceLink = customer.getByRole("link", { name: "الفاتورة" });
  await expect(invoiceLink).toBeVisible();
  await invoiceLink.click();
  await expect(customer).toHaveURL(/\/invoice\//);
  await customerCtx.close();
});
