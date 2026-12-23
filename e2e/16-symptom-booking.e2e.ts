import { expect, test } from "@playwright/test";
import { loginLocal } from "./flows-helpers";
import { pickListVehicle, stubWhatsApp } from "./helpers";

const SYMPTOM = "السيارة تسحب يمين أو يسار";
const SERVICE = "ميزان أذرعة بالكمبيوتر";

const ALL_SYMPTOMS = [
  "السيارة تسحب يمين أو يسار",
  "الدركسون مايل والسيارة ماشية سيدة",
  "الكفرات تاكل من جهة وحدة",
  "طقطقة من تحت عند المطبات",
  "السيارة تتمايل في اللفات",
  "الدركسون ثقيل أو فيه فراغ",
  "السيارة ما تشتغل أو تشتغل بصعوبة",
  "لمبة البطارية ولّعت",
  "لمبة المكينة ولّعت",
  "الأنوار تضعف أو ترمش",
  "المكيف ما يبرد",
  "المفتاح ما يفتح أو ضاع",
];
const ALL_LIGHTS = ["البطارية", "المكينة", "الحرارة", "الزيت", "الفرامل", "ABS", "الوسادة الهوائية", "ضغط الكفرات"];

test("عرَض ينتهي بحجز: من بلاطة الرئيسية إلى طلب «تحت المراجعة» والعرَض في ملاحظاته", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await stubWhatsApp(context);
  const page = await context.newPage();
  await loginLocal(page, "0500000005");

  // الرئيسية: البلاطة الثالثة من ست في «ماذا تحتاج اليوم؟»
  await page.goto("/");
  const tiles = page.locator(".svc-board .svc-name");
  await expect(tiles).toHaveText(["قطع الغيار", "حجز موعد", "وش تحس في سيارتك؟", "طلب سطحة", "كراجي", "الدعم"]);
  await page.locator(".svc-board").getByRole("link", { name: /وش تحس في سيارتك؟/ }).click();
  await expect(page).toHaveURL(/\/symptoms$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("وش تحس في سيارتك؟");
  await expect(page.locator("main#main")).toHaveCount(1);

  // مجموعتان بالترتيب، وفي كل واحدة 6 أعراض، ولا سعر في الصفحة
  await expect(page.locator(".sym-groups h2")).toHaveText(["الميزان وعضلات السيارة", "الكهرباء"]);
  await expect(page.locator(".sym-item")).toHaveCount(12);
  await expect(page.locator(".sym-list > li > .sym-item")).toHaveCount(12);
  await expect(page.getByText(/ر\.س|ريال/)).toHaveCount(0);

  // اختيار العرَض يعرض ثلاثة أشياء: الأقرب، والخدمة المقترحة، وزر الحجز
  const item = page.locator(".sym-item", { hasText: SYMPTOM });
  await expect(item.locator(".sym-near")).toBeHidden();
  await item.locator("summary").click();
  await expect(item.locator(".sym-near")).toHaveText("الأقرب إن الميزان يحتاج ضبط، ونأكده بالفحص.");
  await expect(item.locator(".sym-svc-name")).toHaveText(SERVICE);
  await expect(item.locator(".sym-svc-hint")).toHaveText("تقدر تكمّل مشاويرك، واحجز فحص على راحتك.");
  const book = item.getByRole("link", { name: `احجز ${SERVICE}` });
  await expect(book).toBeVisible();
  await expect(item.locator(".sym-acts a")).toHaveCount(1);

  // المفتوح واحد: فتح عرَض ثانٍ يقفل الأول
  const other = page.locator(".sym-item", { hasText: "طقطقة من تحت عند المطبات" });
  await other.locator("summary").click();
  await expect(other.locator(".sym-near")).toBeVisible();
  await expect(item.locator(".sym-near")).toBeHidden();
  await item.locator("summary").click();

  // زر الحجز: الخدمة مختارة والعرَض مكتوب في الملاحظات
  await book.click();
  await expect(page).toHaveURL(/\/booking\?service=alignment&note=/);
  await expect(page.locator(".svc-group").first().getByRole("checkbox", { name: new RegExp(SERVICE) })).toBeChecked();
  await expect(page.getByLabel(/ملاحظات/)).toHaveValue(SYMPTOM);

  // إكمال الحجز كما في حجز الميزان
  await page.locator('.cal-day:not([aria-disabled="true"])').first().click();
  await page.locator('fieldset:has(> legend:text-is("الفترة")) .choice-opt:not(.is-disabled)').first().click();
  await page.locator('fieldset:has(> legend:text-is("الوقت")) .choice-opt:not(.is-disabled)').first().click();
  await pickListVehicle(page, "تويوتا", "كامري", "2017-2024");
  await expect(page.locator(".booking-summary")).toContainText(SERVICE);
  await page.getByRole("button", { name: "أرسل طلب الحجز" }).click();
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();

  // في طلباتي: الطلب «تحت المراجعة»، وصفحته تعرض العرَض في الملاحظات
  await page.goto("/orders");
  const row = page.locator(".order-row").first();
  await expect(row.locator(".order-name")).toHaveText(SERVICE);
  await expect(row.locator(".live-badge")).toHaveText("تحت المراجعة");
  await row.click();
  await expect(page).toHaveURL(/\/orders\/.+/);
  await expect(page.getByText("تحت المراجعة").first()).toBeVisible();
  const notes = page.locator(".req-details div", { has: page.locator("dt", { hasText: "ملاحظاتك" }) });
  await expect(notes.locator("dd")).toHaveText(SYMPTOM);
  await context.close();
});

test("لمبات الطبلون: الحمراء تروح للسطحة والصفراء لحجز خدمتها، واللون مكتوب كلمة", async ({ page }) => {
  await page.goto("/symptoms");
  await expect(page.locator(".lamp")).toHaveCount(8);
  await expect(page.locator(".lamp-name")).toHaveText(ALL_LIGHTS);

  // الحمراء: الحرارة والزيت والفرامل — «لا تكمّل» و«وقّف واطلب سطحة» إلى /tow
  const red = page.locator('.lamp[data-color="red"]');
  await expect(red.locator(".lamp-name")).toHaveText(["الحرارة", "الزيت", "الفرامل"]);
  for (const lamp of await red.all()) {
    await expect(lamp.locator(".tag")).toHaveText("حمراء");
    await expect(lamp.locator(".lamp-drive")).toHaveText("لا تكمّل");
    await expect(lamp.getByRole("link", { name: /وقّف واطلب سطحة/ })).toHaveAttribute("href", "/tow");
  }

  // الصفراء: «تقدر تكمّل بهدوء» و«احجز فحص» إلى الحجز بخدمتها واللمبة في الملاحظات
  const yellow = page.locator('.lamp[data-color="yellow"]');
  await expect(yellow).toHaveCount(5);
  for (const lamp of await yellow.all()) {
    await expect(lamp.locator(".tag")).toHaveText("صفراء");
    await expect(lamp.locator(".lamp-drive")).toHaveText("تقدر تكمّل بهدوء");
    await expect(lamp.getByRole("link", { name: /احجز فحص/ })).toHaveAttribute("href", /^\/booking\?service=[a-z-]+&note=/);
  }
  const battery = page.locator("#lamp-battery").getByRole("link", { name: /احجز فحص/ });
  await expect(battery).toHaveAttribute("href", `/booking?service=alternator-starter&note=${encodeURIComponent("لمبة البطارية ولّعت")}`);

  // رابط اللمبة يفتح الحجز على خدمتها واللمبة في الملاحظات
  await battery.click();
  await expect(page).toHaveURL(/\/booking\?service=alternator-starter&note=/);
  await expect(page.getByRole("checkbox", { name: /دينمو وسلف/ })).toBeChecked();
  await expect(page.getByLabel(/ملاحظات/)).toHaveValue("لمبة البطارية ولّعت");

  // الحمراء تفتح طلب السطحة
  await page.goto("/symptoms");
  await page.locator("#lamp-oil").getByRole("link", { name: /وقّف واطلب سطحة/ }).click();
  await expect(page).toHaveURL(/\/tow$/);
});

test("العرَض العاجل يعرض رابط السطحة، وعرَض المفتاح يعرض متجر المفاتيح، والرابط العميق يفتح عرَضه", async ({ page }) => {
  await page.goto("/symptoms#hard-start");
  const hard = page.locator("#hard-start");
  await expect(hard.locator(".sym-near")).toBeVisible();
  await expect(hard.getByRole("link", { name: "احجز فحص كهرباء وكمبيوتر" })).toHaveAttribute("href", /^\/booking\?service=electrical-check&note=/);
  await expect(hard.getByRole("link", { name: "اطلب سطحة" })).toHaveAttribute("href", "/tow");

  const key = page.locator("#key-fails");
  await key.locator("summary").click();
  await expect(key.getByRole("link", { name: "احجز مفاتيح وبرمجة" })).toHaveAttribute("href", /^\/booking\?service=keys&note=/);
  await expect(key.getByRole("link", { name: "اطلب طقم مفاتيح" })).toHaveAttribute("href", "/keys");
  await expect(hard.locator(".sym-near")).toBeHidden();

  // لوحة المفاتيح: السطر يأخذ التركيز ويُفتح بـEnter، وارتفاعه 44 على الأقل
  const first = page.locator("#pulls-side > summary");
  await first.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#pulls-side .sym-near")).toBeVisible();
  for (const summary of await page.locator(".sym-item > summary").all()) {
    const box = await summary.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }

  // العرَض المفتوح يُكتب في الرابط، فالرجوع من صفحة الحجز يرجّعه مفتوحاً، وقفله ينظّف الرابط
  await expect(page).toHaveURL(/\/symptoms#pulls-side$/);
  await page.locator("#pulls-side .sym-book").click();
  await expect(page).toHaveURL(/\/booking\?service=alignment&note=/);
  await page.goBack();
  await expect(page).toHaveURL(/\/symptoms#pulls-side$/);
  await expect(page.locator("#pulls-side .sym-near")).toBeVisible();
  await first.click();
  await expect(page.locator("#pulls-side .sym-near")).toBeHidden();
  await expect(page).toHaveURL(/\/symptoms$/);

  // رابط تالف الترميز لا يُسقط الصفحة
  await page.goto("/symptoms#%zz");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("وش تحس في سيارتك؟");
  await expect(page.locator(".sym-item")).toHaveCount(12);
});

test("بدون JavaScript: الأعراض الـ12 وأسماء اللمبات الـ8 وروابط الحجز كلها في الصفحة", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/symptoms");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("وش تحس في سيارتك؟");
  await expect(page.locator(".sym-item > summary .sym-q")).toHaveText(ALL_SYMPTOMS);
  await expect(page.locator(".lamp-name")).toHaveText(ALL_LIGHTS);

  // كل عرَض يحمل «الأقرب» وخدمته ورابط حجزه في الـDOM، ويُفتح بلا JavaScript
  await expect(page.locator(".sym-item .sym-near")).toHaveCount(12);
  await expect(page.locator(".sym-item .sym-svc-name")).toHaveCount(12);
  const hrefs = await page.locator(".sym-item .sym-book").evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
  expect(hrefs).toHaveLength(12);
  for (const href of hrefs) expect(href).toMatch(/^\/booking\?service=[a-z-]+&note=./);
  expect(decodeURIComponent(hrefs[0])).toBe(`/booking?service=alignment&note=${SYMPTOM}`);
  const item = page.locator(".sym-item", { hasText: "المكيف ما يبرد" });
  await item.locator("summary").click();
  await expect(item.locator(".sym-near")).toBeVisible();
  await expect(item.getByRole("link", { name: "احجز كهرباء المكيف" })).toBeVisible();

  // اللمبات محتوى ظاهر كله: المعنى، وهل تكمّل، ورابط الإجراء
  await expect(page.locator(".lamp-meaning")).toHaveCount(8);
  await expect(page.locator('.lamp-act[href="/tow"]')).toHaveCount(3);
  await expect(page.locator('.lamp-act[href^="/booking?service="]')).toHaveCount(5);
  for (const act of await page.locator(".lamp-act").all()) await expect(act).toBeVisible();
  await context.close();
});
