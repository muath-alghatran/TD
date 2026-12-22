import { expect, test, type Locator, type Page } from "@playwright/test";
import { loginLocal } from "./flows-helpers";
import { pickListVehicle, stubWhatsApp } from "./helpers";

const PROBLEM = "صوت طقطقة من قدام مع المطبات";

/** بطاقة خدمة باسمها (العنوان فقط، لا سطرها الصغير) */
function card(page: Page, name: string): Locator {
  return page.locator(".svc-groups .choice-opt").filter({ has: page.locator(".choice-label", { hasText: new RegExp(`^${name}$`) }) });
}

function box(page: Page, name: string): Locator {
  return page.locator(".svc-groups").getByRole("checkbox", { name: new RegExp(`^${name}`) });
}

function formError(page: Page, text: string): Locator {
  return page.locator('.form-error[role="alert"]', { hasText: text });
}

/** اليوم والفترة والوقت: أول خيار متاح */
async function pickSlot(page: Page): Promise<void> {
  await page.locator('.cal-day:not([aria-disabled="true"])').first().click();
  await page.locator('fieldset:has(> legend:text-is("الفترة")) .choice-opt:not(.is-disabled)').first().click();
  await page.locator('fieldset:has(> legend:text-is("الوقت")) .choice-opt:not(.is-disabled)').first().click();
}

test("حجز بخدمتين و«أخرى» بمشكلتها، ثم حذف خدمة من الشرائح: الباقي يظهر في طلباتي والتتبع واللوحة", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await stubWhatsApp(context);
  const customer = await context.newPage();
  await loginLocal(customer, "0500000007");

  await customer.goto("/booking");
  await expect(customer.getByRole("grid")).toBeVisible();
  // سطر «اخترت» مرسوم وهو فارغ (وسعر شغل اليد يظهر بعد اختيار السيارة)
  await expect(customer.locator(".svc-picked")).toContainText("ما اخترت خدمة للحين");
  const cardsTop = (await card(customer, "ميزان أذرعة بالكمبيوتر").boundingBox())?.y ?? 0;

  await card(customer, "بطارية").click();
  // اختيار أول بطاقة لا يدفع البطاقات: ارتفاع السطر محجوز
  expect(Math.abs(((await card(customer, "ميزان أذرعة بالكمبيوتر").boundingBox())?.y ?? 0) - cardsTop)).toBeLessThan(1);
  await card(customer, "ميزان أذرعة بالكمبيوتر").click();
  await card(customer, "أخرى").click();
  await customer.getByLabel("اكتب المشكلة").fill(PROBLEM);

  // الشرائح بترتيب الاختيار، ومربع العلامة ظاهر في المختارة
  const chips = customer.locator(".svc-chip-name");
  await expect(chips).toHaveText(["بطارية", "ميزان أذرعة بالكمبيوتر", "أخرى"]);
  for (const name of ["بطارية", "ميزان أذرعة بالكمبيوتر", "أخرى"]) await expect(box(customer, name)).toBeChecked();
  expect(await card(customer, "بطارية").locator(".check-mark svg").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  expect(await card(customer, "دينمو وسلف").locator(".check-mark svg").evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  // زر الحذف: اسمه «احذف» مع اسم الخدمة، وهدفه 44
  for (const del of await customer.locator(".svc-chip-del").all()) {
    const size = await del.boundingBox();
    expect(size?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(size?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  await expect(customer.locator(".booking-summary-services li")).toHaveText(["بطارية", "ميزان أذرعة بالكمبيوتر", "أخرى"]);

  // حذف خدمة من الشرائح
  await customer.getByRole("button", { name: "احذف ميزان أذرعة بالكمبيوتر" }).click();
  await expect(chips).toHaveText(["بطارية", "أخرى"]);
  await expect(box(customer, "ميزان أذرعة بالكمبيوتر")).not.toBeChecked();
  await expect(customer.locator(".booking-summary-services li")).toHaveText(["بطارية", "أخرى"]);

  await pickSlot(customer);
  await pickListVehicle(customer, "هيونداي", "أكسنت", "2017-2023");
  await customer.getByRole("button", { name: "أرسل طلب الحجز" }).click();
  await expect(customer.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();

  // طلباتي: العنوان المختصر، وتحته الخدمات كاملة والمشكلة
  await customer.goto("/orders");
  const row = customer.locator(".order-row").first();
  await expect(row.locator(".order-name")).toHaveText("بطارية وخدمة أخرى");
  await expect(row.locator(".req-svc")).toContainText("الخدمات: بطارية، أخرى");
  await expect(row.locator(".req-svc")).toContainText(`المشكلة: ${PROBLEM}`);
  await expect(row).not.toContainText("ميزان أذرعة");

  // بطاقة الطلب النشط في الرئيسية
  await customer.goto("/");
  const run = customer.locator(".run.is-live");
  await expect(run.locator(".run-title")).toHaveText("بطارية وخدمة أخرى");
  await expect(run.locator(".req-svc")).toContainText("بطارية، أخرى");
  await expect(run.locator(".req-svc")).toContainText(PROBLEM);

  // تتبع الطلب: القائمة والمشكلة في «تفاصيل الطلب»
  await customer.goto("/orders");
  await row.click();
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("بطارية وخدمة أخرى");
  const details = customer.locator(".req-details");
  await expect(details.locator(".req-svc-list li")).toHaveText(["بطارية", "أخرى"]);
  await expect(details.locator(".req-svc-problem")).toHaveText(PROBLEM);
  await expect(details.getByText("المشكلة", { exact: true })).toBeVisible();

  await context.close();
});

test("التحقق: بلا خدمة «اختر خدمة واحدة على الأقل»، و«أخرى» بلا مشكلة تمنع الإرسال بـ«اكتب المشكلة»", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/booking");
  await expect(page.getByRole("grid")).toBeVisible();
  await pickSlot(page);
  await pickListVehicle(page, "تويوتا", "كامري", "2017-2024");
  const sendButton = page.getByRole("button", { name: "أرسل طلب الحجز" });
  // الزر aria-disabled ما دام النموذج ناقصاً، ويبقى يستقبل الضغط ليُظهر الرسائل
  const send = { click: () => sendButton.click({ force: true }) };

  // لا خدمة: الرسالة، ولا نافذة دخول
  await send.click();
  await expect(formError(page, "اختر خدمة واحدة على الأقل")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // «أخرى» وحدها بلا مشكلة: خانة المشكلة تظهر تحتها مباشرة وتمنع الإرسال برسالتها
  await card(page, "أخرى").click();
  await expect(formError(page, "اختر خدمة واحدة على الأقل")).toHaveCount(0);
  const problem = page.getByLabel("اكتب المشكلة");
  await expect(problem).toBeVisible();
  await expect(problem).toHaveAttribute("maxlength", "300");
  await send.click();
  await expect(formError(page, "اكتب المشكلة")).toBeVisible();
  await expect(problem).toHaveAttribute("aria-invalid", "true");
  expect(await problem.getAttribute("aria-describedby")).toContain(await formError(page, "اكتب المشكلة").getAttribute("id"));
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // أقل من 5 أحرف لا تكفي، والفراغات لا تُحسب
  await problem.fill("  صوت  ");
  await send.click();
  await expect(formError(page, "اكتب المشكلة")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // مع خدمة مختارة أيضاً تبقى المشكلة إلزامية ما دامت «أخرى» مختارة
  await card(page, "بطارية").click();
  await send.click();
  await expect(formError(page, "اكتب المشكلة")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // مشكلة مكتوبة: الطلب يمر إلى نافذة الدخول
  await problem.fill(PROBLEM);
  await expect(formError(page, "اكتب المشكلة")).toHaveCount(0);
  await expect(sendButton).toHaveAttribute("aria-disabled", "false");
  await send.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("الاختيار المتعدد بلوحة المفاتيح: المسافة تختار وتلغي، وTab يصل زر حذف الشريحة، وEnter يحذف والتركيز يبقى", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 900 });
  await page.goto("/booking");
  await expect(page.getByRole("grid")).toBeVisible();
  const focusedName = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? (document.activeElement as HTMLInputElement | null)?.value ?? null);

  // المسافة تختار، والضغطة الثانية تلغي
  await box(page, "بطارية").focus();
  await page.keyboard.press("Space");
  await expect(box(page, "بطارية")).toBeChecked();
  await page.keyboard.press("Space");
  await expect(box(page, "بطارية")).not.toBeChecked();
  await page.keyboard.press("Space");
  await expect(box(page, "بطارية")).toBeChecked();

  // كل بطاقة محطة Tab: التالية «دينمو وسلف»، والتركيز ظاهر على وجه البطاقة
  await page.keyboard.press("Tab");
  expect(await focusedName()).toBe("alternator-starter");
  expect(await card(page, "دينمو وسلف").locator(".choice-face").evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
  await page.keyboard.press("Space");
  await expect(page.locator(".svc-chip-name")).toHaveText(["بطارية", "دينمو وسلف"]);

  // Shift+Tab يرجع عبر البطاقات إلى زرَّي حذف الشريحتين
  let reached = false;
  for (let i = 0; i < 12 && !reached; i++) {
    await page.keyboard.press("Shift+Tab");
    reached = (await focusedName()) === "احذف بطارية";
  }
  expect(reached).toBe(true);
  // وTab للأمام يمر على الشريحة التالية
  await page.keyboard.press("Tab");
  expect(await focusedName()).toBe("احذف دينمو وسلف");
  await page.keyboard.press("Shift+Tab");

  // Enter يحذف «بطارية»، والتركيز ينتقل لزر حذف الشريحة التي حلّت مكانها
  await page.keyboard.press("Enter");
  await expect(page.locator(".svc-chip-name")).toHaveText(["دينمو وسلف"]);
  await expect(box(page, "بطارية")).not.toBeChecked();
  await expect(page.getByRole("button", { name: "احذف دينمو وسلف" })).toBeFocused();

  // المسافة تحذف الأخيرة، والتركيز يروح لأول خانة خدمة لا للصفحة
  await page.keyboard.press("Space");
  await expect(page.locator(".svc-chip")).toHaveCount(0);
  await expect(page.locator(".svc-picked")).toContainText("ما اخترت خدمة للحين");
  await expect(box(page, "ميزان أذرعة بالكمبيوتر")).toBeFocused();

  // «أخرى» بالمسافة تفتح خانة المشكلة، وTab التالي يدخلها
  await box(page, "أخرى").focus();
  await page.keyboard.press("Space");
  await expect(box(page, "أخرى")).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("اكتب المشكلة")).toBeFocused();
});

test("الروابط المسبقة: ‎?service=‎ المكرر بترتيبه، و‎?service=other‎ مع ‎?note=‎ للمشكلة، وبدونها للملاحظات", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto("/booking?service=battery&service=alignment");
  await expect(page.locator(".svc-chip-name")).toHaveText(["بطارية", "ميزان أذرعة بالكمبيوتر"]);
  await expect(box(page, "بطارية")).toBeChecked();
  await expect(box(page, "ميزان أذرعة بالكمبيوتر")).toBeChecked();
  await expect(page.locator(".svc-groups").getByRole("checkbox", { checked: true })).toHaveCount(2);
  await expect(page.locator(".booking-summary-services li")).toHaveText(["بطارية", "ميزان أذرعة بالكمبيوتر"]);
  // الشرائح تلتف على الجوال بلا تمرير أفقي
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

  // المجهول يُهمل والمكرر مرة واحدة
  await page.goto("/booking?service=nope&service=battery&service=battery");
  await expect(page.locator(".svc-chip-name")).toHaveText(["بطارية"]);

  // «أخرى»: الملاحظة تملأ خانة المشكلة لا الملاحظات
  await page.goto(`/booking?service=other&note=${encodeURIComponent(PROBLEM)}`);
  await expect(box(page, "أخرى")).toBeChecked();
  await expect(page.locator(".svc-chip-name")).toHaveText(["أخرى"]);
  await expect(page.getByLabel("اكتب المشكلة")).toHaveValue(PROBLEM);
  await expect(page.getByLabel(/ملاحظات/)).toHaveValue("");
  // إلغاء «أخرى» يخفي الخانة ويحفظ المكتوب، ورجوعها يرجّعه
  await card(page, "أخرى").click();
  await expect(page.getByLabel("اكتب المشكلة")).toHaveCount(0);
  await card(page, "أخرى").click();
  await expect(page.getByLabel("اكتب المشكلة")).toHaveValue(PROBLEM);

  // بدون «أخرى»: الملاحظة للملاحظات كما في مسار الأعراض
  await page.goto(`/booking?service=battery&note=${encodeURIComponent(PROBLEM)}`);
  await expect(box(page, "بطارية")).toBeChecked();
  await expect(page.getByLabel(/ملاحظات/)).toHaveValue(PROBLEM);
  await expect(page.getByLabel("اكتب المشكلة")).toHaveCount(0);

  // طلب عرض التصفية لا يتغير: بلا خانة خدمة
  await page.goto("/booking?package=patrol-2010-2024");
  await expect(page.locator(".svc-groups")).toHaveCount(0);
  await expect(page.locator(".pkg-booking")).toBeVisible();
});
