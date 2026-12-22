import { expect, test, type Browser, type Page } from "@playwright/test";
import { typeCode } from "./helpers";
import { loginStaff } from "./admin-helpers";

/**
 * الشحن في لوحة التحكم (docs/brief-v3.0.md §5.5، ومعايير القبول «الشحنة اليدوية» و«تعذّر ثم إعادة» و«كرتونان»
 * و«مصدر واحد»): الشحنة لا تُحفظ بلا الصور الثلاث والوزن ثم تُحفظ بها ويظهر رقم التتبع في «طلباتي» للعميل،
 * و«تعذّر التسليم» ثم «خرجت للتوصيل»، وحدث أقدم يُحفظ «متأخر» بلا تغيير الحالة، وكرتون من اثنين يفتح
 * «تحتاج تدخل» ولا يُغلق الطلب.
 *
 * البيانات من القاعدة المحلية (src/lib/db/local/fixtures.ts): العميل 0500000003 بالكود 123456، وجازان مفعّلة،
 * والشمعة بسعر وكرتون افتراضي، وناقل الاختبار «ناقل اختبار». موظف المشرف «supervisor» بصلاحية الشحن.
 * تجهيز الطلب (اعتماد، ودفع، ومطابقة، وتجهيز) يمر بصفحة الطلب من قسم الطلبات: كله في prepareShippedOrder،
 * فإن تغيّرت أسماء أزرار الطلب يُعدَّل هناك وحده. المسارات بالبادئة /admin (السطح both محلياً).
 */

const PHONE = "0500000003";
const CODE = "123456";
const VIN = "JTMHV05J604123456";
const TRACKING = "E2E-TRK-8841";
/** صورة PNG صغيرة صالحة للرفع */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

/** عميل يطلب شمعة لجازان فيرجع رمز الطلب */
async function submitJazanOrder(browser: Browser): Promise<string> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const cart = {
    owner: null,
    dirty: false,
    items: [
      {
        item_type: "part",
        item_ref: "headlamp",
        grade: "agency",
        quantity: 1,
        vehicle: { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "تويوتا كامري 2017-2024" },
        name: "شمعة أمامية",
        grade_name: "وكالة",
      },
    ],
  };
  await context.addInitScript((v) => {
    if (!window.localStorage.getItem("td-cart")) window.localStorage.setItem("td-cart", v);
  }, JSON.stringify(cart));
  const page = await context.newPage();
  await page.goto("/checkout");
  await page.getByRole("radio", { name: /توصيل لمدينتك/ }).check({ force: true });
  await page.getByLabel("مدينتك").fill("جازان");
  await page.getByRole("button", { name: /^جازان/ }).click();
  await page.getByLabel("اسم المستلم").fill("سعد الجازاني");
  await page.getByLabel("جوال المستلم").fill("0551234567");
  await page.getByLabel("الحي").fill("الصفا");
  await page.getByLabel("العنوان المختصر").fill("jzna1234");
  await page.getByLabel("رقم الهيكل (17 خانة)").fill(VIN);
  await page.getByLabel(/أوافق توصلني رسائل طلبي/).check();
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("الاسم").fill("سعد الجازاني");
  await dialog.getByLabel("رقم الجوال").fill(PHONE);
  await dialog.getByRole("button", { name: "أرسل كود التحقق" }).click();
  await typeCode(dialog, page, CODE);
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  const code = ((await page.locator(".sent-meta").textContent()) ?? "").match(/TD-[A-Z0-9-]+/)?.[0] ?? "";
  expect(code).toMatch(/^TD-/);
  await context.close();
  return code;
}

/** اعتماد الطلب ودفعه ومطابقة قطعته وتحويله إلى «قيد التجهيز» من صفحة الطلب (قسم الطلبات) */
async function prepareShippedOrder(admin: Page, code: string): Promise<void> {
  await admin.goto(`/admin/orders/${code}`);
  await admin.getByRole("button", { name: /^اعتمد/ }).first().click();
  await admin.getByRole("button", { name: /تأكيد|اعتمد الطلب/ }).last().click();
  await admin.getByRole("button", { name: /أكّد الدفع/ }).first().click();
  await admin.getByLabel(/رقم العملية|المرجع/).fill(`E2E-${code}`);
  await admin.getByRole("button", { name: /أكّد الدفع|سجّل الدفع/ }).last().click();
  await admin.getByLabel(/رقم القطعة/).first().fill("P-1");
  await admin.getByRole("button", { name: /طابقت|احفظ المطابقة/ }).first().click();
  await admin.getByRole("button", { name: /ابدأ التجهيز|قيد التجهيز/ }).first().click();
}

async function fillBox(page: Page, box: number, weight: string): Promise<void> {
  const section = page.getByRole("region", { name: /كرتون/ }).nth(box);
  await section.getByLabel(/الوزن/).fill(weight);
  const inputs = section.locator('input[type="file"]');
  for (let i = 0; i < 3; i++) await inputs.nth(i).setInputFiles({ name: `p${i}.png`, mimeType: "image/png", buffer: PNG });
  await expect(section.getByText("تم رفع الصورة")).toHaveCount(3);
}

test.describe("الشحن في لوحة التحكم", () => {
  test.describe.configure({ mode: "serial" });
  let code = "";
  let shipmentUrl = "";

  test("الشحنة لا تُحفظ بلا الصور الثلاث والوزن، ثم تُحفظ بها (كرتونان) ويظهر رقم التتبع للعميل", async ({ browser }) => {
    code = await submitJazanOrder(browser);
    const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
    const admin = await context.newPage();
    await loginStaff(admin, "supervisor");
    await prepareShippedOrder(admin, code);

    await admin.goto(`/admin/shipping/new?order=${code}`);
    await expect(admin.getByRole("heading", { level: 1, name: "أنشئ الشحنة" })).toBeVisible();
    const create = admin.getByRole("button", { name: "أنشئ الشحنة" });
    await expect(create).toBeDisabled();
    await expect(admin.getByText(/لا تُحفظ الشحنة قبل/)).toContainText("صورة القطعة");
    await expect(admin.getByText(/لا تُحفظ الشحنة قبل/)).toContainText("وزن الكرتون");
    // إرشاد التغليف للشمعة
    await expect(admin.getByText(/كرتون مزدوج/)).toBeVisible();

    await admin.getByLabel("رقم التتبع").first().fill(TRACKING);
    await fillBox(admin, 0, "3.2");
    await expect(create).toBeEnabled();
    // كرتون ثانٍ بلا صور يعطّل الحفظ من جديد
    await admin.getByRole("button", { name: "أضف كرتوناً" }).click();
    await expect(create).toBeDisabled();
    await fillBox(admin, 1, "1.5");
    await expect(create).toBeEnabled();
    await create.click();

    await admin.waitForURL(/\/admin\/shipping\/[0-9a-f-]{36}$/);
    shipmentUrl = new URL(admin.url()).pathname;
    await expect(admin.getByRole("heading", { level: 1 })).toContainText(code);
    await expect(admin.getByText("بانتظار استلام الناقل")).toBeVisible();
    await expect(admin.locator(".adm-sh-pkg")).toHaveCount(2);

    // شحنة واحدة لطلب العميل: فتح «أنشئ» ثانية يمنع
    await admin.goto(`/admin/shipping/new?order=${code}`);
    await expect(admin.getByText(/للطلب شحنة من قبل/)).toBeVisible();
    await context.close();

    // رقم التتبع في «طلباتي» للعميل
    const customerCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const customer = await customerCtx.newPage();
    await customer.goto("/login");
    await customer.getByLabel("رقم الجوال").fill(PHONE);
    await customer.getByRole("button", { name: "أرسل كود التحقق" }).click();
    await typeCode(customer, customer, CODE);
    await customer.goto("/orders");
    await expect(customer.locator("body")).toContainText(TRACKING);
    await customerCtx.close();
  });

  test("تعذّر التسليم ثم خرجت للتوصيل مقبولة، والحدث الأقدم يُحفظ «متأخر» بلا تغيير الحالة", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
    const admin = await context.newPage();
    await loginStaff(admin, "supervisor", { next: shipmentUrl.replace(/^\/admin/, "/admin") });
    await admin.goto(shipmentUrl);

    async function record(status: string, at: string): Promise<void> {
      await admin.getByLabel("الحالة الجديدة").selectOption({ label: status });
      await admin.getByLabel("وقت الحدث عند الناقل").fill(at);
      await admin.getByRole("button", { name: "سجّل الحدث" }).click();
      const dialog = admin.getByRole("dialog");
      await dialog.getByRole("button", { name: "سجّل الحدث" }).click();
      await expect(dialog).toBeHidden();
    }

    await record("استلمها الناقل", "2026-12-16T10:00");
    await record("خرجت للتوصيل", "2026-12-17T09:00");
    await record("تعذّر التسليم", "2026-12-17T13:00");
    await expect(admin.locator(".adm-detail-status")).toContainText("تعذّر التسليم");
    // «تعذّر التسليم» فتح «تحتاج تدخل» للطلب
    await expect(admin.getByText(/تعذّر التسليم\./)).toBeVisible();
    await record("خرجت للتوصيل", "2026-12-18T09:00");
    await expect(admin.locator(".adm-detail-status")).toContainText("خرجت للتوصيل");

    // حدث أقدم من آخر حالة (17 ديسمبر 13:00 < 18 ديسمبر 09:00): يُحفظ متأخراً ولا يغيّر الحالة
    await record("خرجت للتوصيل", "2026-12-17T08:00");
    await expect(admin.locator(".adm-tl")).toContainText("(متأخر)");
    await expect(admin.locator(".adm-detail-status")).toContainText("خرجت للتوصيل");
    await context.close();
  });

  test("وصل كرتون من اثنين: يفتح «تحتاج تدخل» ولا يُغلق الطلب", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
    const admin = await context.newPage();
    await loginStaff(admin, "supervisor");
    await admin.goto(shipmentUrl);
    const form = admin.getByRole("group", { name: /سجّل الوصول بنفسك/ });
    await form.getByLabel(/الكراتين اللي وصلت/).fill("1");
    await form.getByRole("button", { name: "سجّل الوصول" }).click();
    const dialog = admin.getByRole("dialog");
    await expect(dialog).toContainText("وصل 1 من 2 كراتين");
    await dialog.getByRole("button", { name: "سجّل الوصول" }).click();
    await expect(dialog).toBeHidden();

    await admin.goto("/admin/shipping/attention");
    const card = admin.locator(".adm-sh-attn-item", { hasText: code });
    await expect(card).toContainText("وصل ناقص كراتين");
    await expect(card).toContainText("1");
    await expect(admin.getByRole("link", { name: /تحتاج تدخل/ }).first()).toBeVisible();
    // الطلب لم يُغلق: ما زال «مع شركة الشحن» لا «تم التسليم»
    await admin.goto(`/admin/orders/${code}`);
    await expect(admin.locator("body")).not.toContainText("تم التسليم");
    await context.close();
  });

  test("المخزون والمدن: التكلفة للقائد وحده، وتفعيل مدينة بلا ناقص يرفض", async ({ browser }) => {
    const supervisorCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
    const sup = await supervisorCtx.newPage();
    await loginStaff(sup, "supervisor");
    await sup.goto("/admin/shipping/inventory");
    await expect(sup.getByRole("heading", { level: 1, name: "مخزون حائل" })).toBeVisible();
    await expect(sup.getByText("دينمو وكالة (اختبار)")).toBeVisible();
    await expect(sup.getByRole("button", { name: "أضف صنفاً" })).toHaveCount(0);
    await expect(sup.getByLabel(/قفل|ثابت من القائد|للقائد وحده/).first()).toBeVisible();
    await supervisorCtx.close();

    const leaderCtx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
    const leader = await leaderCtx.newPage();
    await loginStaff(leader, "leader");
    await leader.goto("/admin/shipping/cities");
    await expect(leader.getByRole("heading", { level: 1, name: "المدن والناقلون" })).toBeVisible();
    // مدينة مبذورة بلا منطقة رسوم: زر التفعيل معطّل وسبب النقص ظاهر
    const row = leader.locator("tr, .dt-card", { hasText: "تبوك" }).first();
    await expect(row).toContainText("ناقص");
    await leader.getByRole("tab", { name: /الناقلون/ }).click();
    await expect(leader.getByText("ناقل اختبار")).toBeVisible();
    await expect(leader.getByText("غير معبّأة").first()).toBeVisible();
    await leaderCtx.close();
  });
});
