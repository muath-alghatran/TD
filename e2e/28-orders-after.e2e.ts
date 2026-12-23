import { expect, test, type Page } from "@playwright/test";
import { loginLocal } from "./flows-helpers";
import { deliverSeeded, seedOrder } from "./orders-helpers";

/**
 * ما بعد الطلب (برومت v3.0 §4.1 و§4.5) على القاعدة المحلية: التقييم لمرة واحدة، والإرجاع خلال 7 أيام بإيصال،
 * وكرتونان يصل منهما واحد فيفتح «تحتاج تدخل» ولا يُغلق، والتحديث الحي إلى «تم التسليم»، والفاتورة (رابطها
 * وQR وإخفاء الجوال وعنوان التسليم)، والإلغاء قبل الدفع، ونقص رقم الهيكل واستئناف العدّاد. كل اختبار يبذر
 * طلبه بنفسه ويفتحه بمعرّفه فلا يتأثر بطلبات غيره على الرقم نفسه.
 */

const PHONE = "0500000009";
const PHONE_SHIP = "0500000008";

async function noHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test("صفحة الطلب: أوقاتها من الخادم بتوقيت الرياض كما يكتبها المتصفح، بلا خطأ ترطيب", async ({ page }) => {
  // الخادم يعمل بتوقيت UTC مثل Vercel والمتصفح بتوقيت الرياض (playwright.config يضبط الاثنين). حين كُتب الوقت
  // بتوقيت من يرسمه اختلف نص الخادم عن نص المتصفح بثلاث ساعات ورمى React خطأ ترطيب (القرار 382)
  await page.setViewportSize({ width: 390, height: 844 });
  await loginLocal(page, PHONE);
  const order = await seedOrder(page, "delivered_pickup");
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  // ما يكتبه الخادم قبل أي JavaScript: أوقات السجل الزمني، ووقت الإرسال في «تفاصيل الطلب»
  const response = await page.request.get(`/orders/${order.id}`);
  expect(response.status()).toBe(200);
  const serverHtml = await response.text();
  const serverTimes = [...serverHtml.matchAll(/<span class="tl-time">([^<]+)<\/span>/g)].map((match) => match[1]);
  expect(serverTimes.length, "أوقات السجل الزمني في مستند الخادم").toBeGreaterThan(0);
  const serverSent = serverHtml.match(/<dt>أُرسل<\/dt><dd>([^<]+)<\/dd>/)?.[1] ?? "";
  for (const time of [...serverTimes, serverSent]) expect(time).toMatch(/^\d{1,2} \S+، \d{2}:\d{2} [صم]$/);

  await page.goto(`/orders/${order.id}`);
  await page.waitForLoadState("load");
  await expect(page.locator(".live-badge").first()).toHaveText("تم التسليم");
  // بعد الترطيب: React ربط عناصر الصفحة
  await page.waitForFunction(() => {
    const el = document.querySelector(".tl-time");
    return el !== null && Object.keys(el).some((key) => key.startsWith("__reactFiber"));
  });
  expect(await page.locator(".tl-time:not(.now)").allTextContents()).toEqual(serverTimes);
  await expect(page.locator('dt:text-is("أُرسل") + dd')).toHaveText(serverSent);
  // والوقت وقت الرياض: الطلب بُذر الآن، فآخر أوقاته ضمن دقائق من ساعة الرياض الحالية
  const last = serverTimes[serverTimes.length - 1].match(/(\d{2}):(\d{2}) ([صم])$/)!;
  const shownMinutes = ((Number(last[1]) % 12) + (last[3] === "م" ? 12 : 0)) * 60 + Number(last[2]);
  const riyadh = new Date(Date.now() + 3 * 3_600_000);
  const nowMinutes = riyadh.getUTCHours() * 60 + riyadh.getUTCMinutes();
  const apart = Math.abs(nowMinutes - shownMinutes);
  expect(Math.min(apart, 1440 - apart), `آخر وقت معروض ${last[0]} والساعة في الرياض ${riyadh.toISOString().slice(11, 16)}`).toBeLessThanOrEqual(10);
  expect(errors.filter((text) => /#418|#423|#425|hydrat/i.test(text))).toEqual([]);
});

test("طلب قطعة مسلَّم: نص التسليم بلا «القطع المركبة»، بلا وثيقة، تقييم لمرة واحدة، وإرجاع بإيصال", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginLocal(page, PHONE);
  const order = await seedOrder(page, "delivered_pickup");

  await page.goto(`/orders/${order.id}`);
  await expect(page.locator("main#main")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.locator(".live-badge").first()).toHaveText("تم التسليم");
  await expect(page.locator(".track-now")).toHaveText("تم التسليم. فاتورتك وضمان كل قطعة تحت.");
  await expect(page.locator("main#main")).not.toContainText("القطع المركبة");
  await expect(page.getByRole("link", { name: "وثيقة الصيانة" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "الفاتورة" })).toBeVisible();
  // بنود الطلب بأسعارها وضمانها والإجمالي
  const lines = page.locator(".order-lines");
  await expect(lines).toContainText("الإجمالي");
  await expect(lines).toContainText("ر.س");
  await noHorizontalScroll(page);
  // الوثيقة لطلب القطعة غير المركبة: رسالة واضحة
  await page.goto(`/orders/${order.id}/document`);
  await expect(page.getByRole("heading", { level: 1, name: "طلب القطعة ما له وثيقة صيانة" })).toBeVisible();

  // التقييم لمرة واحدة
  await page.goto(`/orders/${order.id}`);
  await page.getByRole("link", { name: "قيّم طلبك" }).click();
  await page.waitForURL(/\/review\/[^/]+$/);
  const reviewUrl = page.url();
  await expect(page.getByRole("heading", { level: 1, name: "قيّم طلبك" })).toBeVisible();
  await page.getByRole("button", { name: "أرسل التقييم" }).click();
  await expect(page.locator(".form-error[role=alert]")).toHaveText("اختر تقييماً من 1 إلى 5");
  await page.getByRole("group", { name: "القطعة أو الخدمة" }).getByText("5", { exact: true }).click();
  // الأبعاد الثلاثة لطلب التوصيل فقط: الاستلام من المركز يسأل عن القطعة وطابقت أو لا
  await expect(page.getByRole("group", { name: "التغليف" })).toHaveCount(0);
  await page.getByRole("group", { name: "القطعة طابقت سيارتك؟" }).getByText("إي، طابقت").click();
  await page.getByLabel("تعليقك (اختياري)").fill("قطعة ممتازة وتركيب سريع");
  await page.getByRole("button", { name: "أرسل التقييم" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "وصل تقييمك" })).toBeVisible();
  await page.goto(reviewUrl);
  await expect(page.getByRole("heading", { level: 1, name: "قيّمت هذا الطلب من قبل" })).toBeVisible();
  await page.goto(`/orders/${order.id}`);
  await expect(page.getByRole("link", { name: "قيّم طلبك" })).toHaveCount(0);

  // الإرجاع خلال المدة: السبب اختياري في العدول، والإيصال برقمه ووقته
  await page.getByRole("link", { name: /طلب إرجاع/ }).click();
  await page.waitForURL(/\/orders\/[^/]+\/return$/);
  await expect(page.getByRole("heading", { level: 1, name: "إرجاع أو بلاغ تلف" })).toBeVisible();
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.locator(".form-error[role=alert]")).toHaveText("اختر القطعة اللي تبي ترجعها");
  await page.locator(".return-lines input[type=checkbox]").first().check();
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "وصل طلبك" })).toBeVisible();
  await expect(page.getByTestId("return-receipt")).toHaveText(/^TD-R-\d{5}$/);
  await page.getByRole("link", { name: "ارجع للطلب" }).click();
  await expect(page.locator(".req-details")).toContainText("إرجاع (عدول)");
});

test("كرتونان: يصل واحد فيفتح «تحتاج تدخل» ولا يُغلق، ثم التسليم يظهر حياً، والفاتورة وQR وإخفاء الجوال والعنوان", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 900 });
  await loginLocal(page, PHONE_SHIP);
  const order = await seedOrder(page, "shipped_two_cartons");

  await page.goto(`/orders/${order.id}`);
  await expect(page.locator(".live-badge").first()).toHaveText("مع شركة الشحن");
  const ship = page.locator(".order-ship");
  await expect(ship).toContainText("TRK-");
  await expect(ship.locator("dd", { hasText: /^2$/ })).toBeVisible();
  // الوصول المتوقع يوم بلا ساعة: المشرف يدخل تاريخاً فقط، وساعة حفظه ليست موعداً (القرار 384)
  await expect(ship.locator('dt:text-is("الوصول المتوقع") + dd')).toHaveText(/^\d{1,2} \S+$/);
  await expect(page.locator(".track-road")).toContainText("الشحن");

  // وصلت سليمة؟ بعدد الكراتين
  await page.getByRole("button", { name: "وصلت سليمة؟" }).click();
  const count = page.getByLabel(/كم كرتون وصلك/);
  await expect(count).toHaveValue("2");
  await count.fill("1");
  await page.getByRole("button", { name: "سجّل الوصول" }).click();
  await expect(page.locator(".order-done").first()).toContainText("سجّلنا ملاحظتك");
  await expect(page.locator(".live-badge").first()).toHaveText("مع شركة الشحن");
  await expect(page.locator(".order-flag")).toBeVisible();
  await expect(page.getByRole("button", { name: "وصلت سليمة؟" })).toHaveCount(0);
  await expect(ship).toContainText("وصول");

  // المشرف يسلّم الطلب: يظهر عند العميل خلال ثوانٍ بلا إعادة تحميل
  await deliverSeeded(page, order.id);
  await expect(page.locator(".live-badge").first()).toHaveText("تم التسليم", { timeout: 20_000 });

  // الفاتورة: رابطها من الطلب، نوعها كما صدرت، «تجربة»، QR، الجوال مخفي، وبلا عنوان التسليم
  await page.getByRole("link", { name: "الفاتورة" }).click();
  await page.waitForURL(/\/invoice\/[^/]+$/);
  await expect(page.locator("main#main")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/فاتورة ضريبية مبسطة|فاتورة مبيعات/);
  await expect(page.locator(".inv-trial")).toContainText("تجربة");
  await expect(page.locator(".inv svg.qr")).toHaveCount(1);
  await expect(page.locator(".inv-table tbody tr").first()).toBeVisible();
  const text = await page.locator("main#main").innerText();
  expect(text).not.toContain(PHONE_SHIP);
  expect(text).not.toContain("JZNA1234");
  expect(text).not.toContain("الصفا");
  expect(text).toContain("•");
  await expect(page.getByRole("button", { name: "اطبع A4" })).toBeVisible();
  await expect(page.getByRole("button", { name: "اطبع إيصال 80 مم" })).toBeVisible();
  // الطباعة: الفاتورة وحدها بلا الأشرطة وأزرار الطباعة
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".inv")).toBeVisible();
  for (const chrome of [".topbar", ".back-row", ".inv-actions", ".site-header"]) await expect(page.locator(chrome).first()).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  // رمز غير موجود
  await page.goto("/invoice/not-a-real-token-at-all-1234");
  await expect(page.getByRole("heading", { level: 1, name: "الفاتورة غير موجودة" })).toBeVisible();

  // بلاغ التلف خلال 48 ساعة بصورة إلزامية
  await page.goto(`/orders/${order.id}`);
  await page.getByRole("link", { name: /طلب إرجاع|بلاغ تلف/ }).click();
  await page.waitForURL(/\/return$/);
  await page.getByText("تلف في الشحن").click();
  await page.locator(".return-lines input[type=checkbox]").first().check();
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.locator(".form-error[role=alert]")).toHaveText("أضف صورة التلف");
});

test("نقص رقم الهيكل: «بانتظار بيانات منك» والعدّاد متوقف، والاستئناف برقم الهيكل، ثم الإلغاء قبل الدفع", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1000 });
  await loginLocal(page, PHONE);
  const waiting = await seedOrder(page, "awaiting_vin");
  expect(waiting.stage).toBe("awaiting_data");

  await page.goto(`/orders/${waiting.id}`);
  await expect(page.locator(".live-badge").first()).toHaveText("بانتظار بيانات منك");
  await expect(page.getByTestId("order-deadline")).toContainText("متوقف");
  await page.getByRole("button", { name: "أكمل بياناتك" }).click();
  await page.getByRole("button", { name: "أكمل الطلب" }).click();
  await expect(page.locator(".form-error[role=alert]")).toContainText("الهيكل");
  await page.getByLabel("رقم الهيكل (17 خانة)").fill("JTMHV05J604123456");
  await page.getByRole("button", { name: "أكمل الطلب" }).click();
  await expect(page.locator(".order-done").first()).toContainText("العدّاد كمّل");
  await expect(page.locator(".live-badge").first()).toHaveText("تحت المراجعة");
  // موعد الرد بالدوام: يوم وساعة
  await expect(page.getByTestId("order-deadline")).toContainText(/نرد قبل (الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|السبت)/);

  // إلغاء قبل الدفع
  await page.getByRole("button", { name: "ألغِ الطلب" }).click();
  await page.getByRole("button", { name: "نعم، ألغِ الطلب" }).click();
  await expect(page.locator(".live-badge").first()).toHaveText("ملغي");

  // قائمة طلباتي بالقاعدة: الصف بعنوانه وحالته
  await page.goto("/orders");
  await expect(page.locator(".order-row", { hasText: waiting.code })).toContainText("ملغي");
  await noHorizontalScroll(page);
});
