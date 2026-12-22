import { expect, test } from "@playwright/test";
import { digitsLeftToRight, loginInDialog, pickListVehicle, stubWhatsApp } from "./helpers";

test("طلب قطعة من نظام جديد: سيارتك، ثم النظام وفئته وقطعته، ثم صفحة القطعة بالجودتين، وطلب «تحت المراجعة»", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await stubWhatsApp(context);
  const page = await context.newPage();
  await page.goto("/parts");
  await expect(page.getByRole("heading", { level: 1, name: "قطع الغيار لسيارتك" })).toBeVisible();

  // الخطوة 1 — سيارتك: ماركة ثم موديل ثم جيل كأزرار، ثم شريحة بزر «تغيير»
  const field = page.locator(".vehicle-field");
  await field.getByRole("button", { name: "تويوتا", exact: true }).click();
  await field.getByRole("button", { name: "كامري", exact: true }).click();
  // مدى السنوات على زر الجيل بنفس ترتيبه في شريحة السيارة: الأقدم يمين
  expect(await digitsLeftToRight(field.getByRole("button", { name: "2017-2024", exact: true }))).toEqual(["2024", "2017"]);
  await field.getByRole("button", { name: "2017-2024", exact: true }).click();
  const chip = page.locator(".vchip");
  await expect(chip.locator(".vchip-label")).toHaveText("تويوتا كامري 2017-2024");
  expect(await digitsLeftToRight(chip.locator(".vchip-label"))).toEqual(["2024", "2017"]);

  // الخطوة 2 — القطعة: بحث واحد، والأنظمة الأربعة بلاطات، والقطع الشائعة صف يُسحب أفقياً
  await expect(page.getByRole("searchbox")).toHaveCount(1);
  const tiles = page.locator(".sys-tile");
  await expect(tiles.locator(".svc-name")).toHaveText(["الكهرباء", "التكييف", "الميزان وعضلات السيارة", "الميكانيكا العامة"]);
  const common = page.locator(".common-row");
  await expect(common.getByRole("link")).toHaveCount(10);
  expect(await common.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // النظام يفتح فئاته ثم قطعه، وهو في الرابط
  await tiles.filter({ hasText: "الميزان وعضلات السيارة" }).click();
  await expect(page).toHaveURL(/\/parts\?system=chassis$/);
  const panel = page.locator(".sys-panel");
  await expect(panel.getByRole("heading", { level: 3, name: "الميزان وعضلات السيارة" })).toBeFocused();
  await expect(tiles.filter({ hasText: "الميزان وعضلات السيارة" })).toHaveAttribute("aria-current", "true");
  await expect(panel.locator("details[open] summary").first()).toContainText("عضلات السيارة");
  await panel.getByRole("link", { name: /^مقص أمامي/ }).click();

  // الخطوة 3 — صفحة القطعة: اسمها وشكلها ومكانها، والسيارة باقية معها
  await expect(page).toHaveURL(/\/parts\/front_arm$/);
  await expect(page.getByRole("heading", { level: 1, name: "مقص أمامي" })).toBeVisible();
  await expect(page.locator(".part-head-shape svg.part-shape")).toBeVisible();
  await expect(page.locator(".part-where")).toContainText("عضلات السيارة والدركسون الأمامية");
  await expect(page.locator(".vchip-label")).toHaveText("تويوتا كامري 2017-2024");

  // الجودتان جنب بعض، والاختيار بينهما
  const grades = page.locator(".grade-pair .choice-opt");
  await expect(grades).toHaveCount(2);
  await grades.filter({ hasText: "درجة أولى" }).click();
  await expect(page.getByRole("radio", { name: /درجة أولى/ })).toBeChecked();

  // أضف للسلة ثم السلة ثم إتمام الطلب (استلام من المركز)، والدخول عند «أرسل الطلب»
  await page.getByRole("button", { name: "أضف للسلة" }).click();
  await page.getByRole("link", { name: "افتح السلة" }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await page.getByRole("link", { name: "أتمم الطلب" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "إتمام الطلب" })).toBeVisible();
  await page.getByRole("radio", { name: /استلام من المركز/ }).check({ force: true });
  await page.getByLabel(/أوافق توصلني رسائل طلبي/).check();
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await loginInDialog(page);
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();

  // في طلباتي: طلب القطعة «تحت المراجعة» بسيارته
  await page.getByRole("link", { name: "عرض طلباتي" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /مقص أمامي/ })).toBeVisible();
  await expect(page.locator(".job-head")).toContainText("تويوتا كامري 2017-2024");

  // السيارة انحفظت في كراجي مع أول طلب، وصفحة القطع تبدأ منها
  await page.goto("/garage");
  await expect(page.getByRole("heading", { level: 2, name: "تويوتا كامري 2017-2024" })).toBeVisible();
  await page.goto("/parts");
  await expect(page.locator(".vchip-hint")).toHaveText("التوافق مع سيارتك يتأكد في رسالة التأكيد");
  await context.close();
});

test("القطع: البحث يفتح صفحة القطعة، وتغيير السيارة يفتح المنتقي، والنظام بفئة واحدة يعرض قطعه مباشرة", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const page = await context.newPage();
  await page.goto("/parts?system=ac");

  // التكييف فئة واحدة: قطعه مباشرة بلا طي
  const panel = page.locator(".sys-panel");
  await expect(panel.locator("details")).toHaveCount(0);
  await expect(panel.getByRole("link", { name: /كمبروسر مكيف/ })).toBeVisible();
  // النظام المفتوح تحت مخطط السيارة (برومت v2.1، القسم 7)، فالقادم برابطه ينزل له
  await expect(page.locator("#sys-ac-title")).toBeInViewport();
  // حقل السيارة يصل من الخادم ويكتمل مع تشغيل الصفحة، فيُنتظر قبل الضغط
  await expect(page.locator(".parts-vehicle .vpanel")).toBeVisible();
  // ضغطة ثانية على البلاطة المفتوحة تقفلها
  await page.locator(".sys-tile", { hasText: "التكييف" }).click();
  await expect(page).toHaveURL(/\/parts$/);
  await expect(panel).toHaveCount(0);

  // موديل بجيل واحد ينتهي عند الموديل، و«تغيير» يرجّع المنتقي ومعه «إبقاء»
  await pickListVehicle(page, "تويوتا", "لاندكروزر 70 (شاص)", null);
  await expect(page.locator(".vchip-label")).toHaveText("تويوتا لاندكروزر 70 (شاص)");
  await page.getByRole("button", { name: /^تغيير السيارة/ }).click();
  await expect(page.getByRole("button", { name: "إبقاء تويوتا لاندكروزر 70 (شاص)" })).toBeVisible();
  // موديل بلا أجيال مسجلة يطلب السنة
  await page.getByRole("button", { name: "غيّر الماركة: تويوتا" }).click();
  await page.locator(".vehicle-field").getByRole("button", { name: "مازدا", exact: true }).click();
  await page.locator(".vehicle-field .vbtn-grid .vbtn").first().click();
  await expect(page.locator(".vpick-title")).toHaveText("اختر سنة الصنع");
  await page.locator(".vehicle-field").getByRole("button", { name: "2021", exact: true }).click();
  await expect(page.locator(".vchip-label")).toHaveText(/^مازدا .+ 2021$/);

  // «سيارتك مو في القائمة؟» بكتابة حرة
  await page.getByRole("button", { name: /^تغيير السيارة/ }).click();
  await page.locator(".vehicle-field").getByRole("button", { name: "سيارتك مو في القائمة؟" }).click();
  await page.getByLabel("اكتب سيارتك").fill("بيجو 3008 2021");
  await page.getByRole("button", { name: "اعتمد هذي السيارة" }).click();
  await expect(page.locator(".vchip-label")).toHaveText("بيجو 3008 2021");

  // البحث بأسماء السوق يفتح صفحة القطعة، والسيارة باقية
  await page.getByRole("searchbox").fill("مارش");
  await page.locator(".search-hit").first().click();
  await expect(page).toHaveURL(/\/parts\/starter$/);
  await expect(page.getByRole("heading", { level: 1, name: "سلف" })).toBeVisible();
  await expect(page.locator(".vchip-label")).toHaveText("بيجو 3008 2021");

  // رابط بقطعة غير منشورة يرجع لصفحة القطع
  await page.goto("/parts/no-such-part");
  await expect(page).toHaveURL(/\/parts$/);

  // اسم القسم في البحث يفتح قسمه: النظام باسمه، والفئة مفتوحة داخل نظامها والتركيز عليها
  const search = page.getByRole("searchbox");
  await search.fill("عضلات");
  const hits = page.locator(".search-results .search-hit");
  await expect(hits).toHaveCount(1);
  await expect(hits.first()).toContainText("الميزان وعضلات السيارة");
  await expect(page.locator(".parts-search .scope-note")).toHaveCount(0);
  await hits.first().click();
  await expect(page).toHaveURL(/\/parts\?system=chassis$/);
  await expect(page.locator("#sys-chassis-title")).toBeFocused();

  await search.fill("فرامل");
  await expect(hits.first()).toContainText("الفرامل");
  await expect(hits.first()).toContainText("في الميكانيكا العامة");
  await expect(hits.nth(1)).toContainText("قماش أمامي");
  await hits.first().click();
  await expect(page).toHaveURL(/\/parts\?system=mechanics&cat=brakes$/);
  await expect(page.locator(".sys-panel details[open]")).toHaveCount(1);
  await expect(page.locator("#pcat-brakes > summary")).toBeFocused();
  await expect(page.locator("#pcat-brakes").getByRole("link", { name: /قماش أمامي/ })).toBeInViewport();

  // العميل يطوي الفئة ويرجع لنفس النتيجة: الرابط لا يتغير، والفئة تُفتح وتظهر والتركيز عليها
  await page.locator("#pcat-brakes > summary").click();
  await expect(page.locator("#pcat-brakes")).not.toHaveAttribute("open", "");
  await search.scrollIntoViewIfNeeded();
  await hits.first().click();
  await expect(page).toHaveURL(/\/parts\?system=mechanics&cat=brakes$/);
  await expect(page.locator("#pcat-brakes")).toHaveAttribute("open", "");
  await expect(page.locator("#pcat-brakes > summary")).toBeFocused();
  await expect(page.locator("#pcat-brakes").getByRole("link", { name: /قماش أمامي/ })).toBeInViewport();

  // الفئة الأولى مفتوحة أصلاً: لو طواها العميل ثم سمّاها في البحث تُفتح من جديد
  await page.goto("/parts?system=mechanics");
  // قبل اكتمال التحميل تظهر الأنظمة الأربعة كلها مفتوحة: ننتظر المتجر نفسه بنظامه الواحد، وشريحة
  // السيارة التي لا تظهر إلا بعد أن يعمل المتجر في المتصفح
  await expect(page.locator(".sys-panel")).toHaveCount(1);
  await expect(page.locator(".vchip-label")).toHaveText("بيجو 3008 2021");
  await expect(page.locator(".sys-panel details[open]")).toHaveCount(1);
  const first = page.locator(".sys-panel details").first();
  await expect(first).toHaveAttribute("open", "");
  await first.locator("summary").click();
  await expect(first).not.toHaveAttribute("open", "");
  await search.fill("رديتر");
  await expect(hits.first()).toContainText("في الميكانيكا العامة");
  await hits.first().click();
  await expect(page).toHaveURL(/\/parts\?system=mechanics&cat=\w+$/);
  await expect(first).toHaveAttribute("open", "");
  await expect(first.locator("summary")).toBeFocused();
  await context.close();
});

test("بدون JavaScript: الأنظمة الأربعة بفئاتها وقطعها ظاهرة، وأنواع الأطقم وسؤال البصمة والعادي", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/parts");
  await expect(page.locator(".sys-panel")).toHaveCount(4);
  await expect(page.locator(".sys-panel details:not([open])")).toHaveCount(0);
  expect(await page.locator('.sys-panel a[href^="/parts/"]').count()).toBe(83);
  // الظاهر فقط: خادم التطوير يرسل معها نسخة المتصفح مخفية بانتظار JavaScript
  await expect(page.locator(".common-row a:visible")).toHaveCount(10);
  await expect(page.locator('.sys-tile[href="#sys-chassis"]')).toBeVisible();

  await page.goto("/parts/front_arm");
  await expect(page.getByRole("heading", { level: 1, name: "مقص أمامي" })).toBeVisible();
  await expect(page.locator(".grade-pair .choice-opt")).toHaveCount(2);

  await page.goto("/keys");
  await expect(page.locator(".kset-static .kset-name")).toHaveText(["طقم مفاتيح بصمة", "طقم مفاتيح عادي"]);
  await expect(page.getByText("وش الفرق بين البصمة والعادي؟")).toBeVisible();
  await context.close();
});
