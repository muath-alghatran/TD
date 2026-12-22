import { expect, test, type Browser, type Page } from "@playwright/test";
import { chooseShipDelivery, loginStaff } from "./admin-helpers";
import { loginLocal } from "./flows-helpers";
import { pickListVehicle, typeCode } from "./helpers";

/**
 * معالجة الطلبات في لوحة التحكم (docs/brief-v3.0.md §5.3 والملحق ب 9.3 و7.1، ومعايير القبول «سلة لجازان»
 * و«طلب تسعير» و«واتساب» و«الصلاحيات» و«وثيقة الصيانة»):
 * 1. اعتماد طلب قطع لجازان بمبلغ محسوب بلا خانة مبلغ، ثم فتح wa.me لا يبدأ المهلة و«أرسلتها» يبدؤها.
 * 2. بند بلا سعر: المشرف ينتظر، والقائد يسعّر «لهذه السيارة»، فيعتمد المشرف.
 * 3. «استرد» لا يظهر لمشرف بلا صلاحية الاسترداد (supervisor2) ويظهر لمن يملكها.
 * 4. تسليم حجز ميزان بالكشفية يصدر وثيقة الصيانة ويظهر رابط التحقق.
 *
 * البيانات من القاعدة المحلية (src/lib/db/local/fixtures.ts): العملاء 0500000001 إلى 0500000009 بالكود 123456،
 * والشمعة الأمامية «وكالة» مسعّرة و«درجة أولى» بلا سعر، وجازان مفعّلة. الموظفون من e2e/admin-helpers.ts.
 * المسارات بالبادئة /admin (السطح both محلياً).
 */

const CODE = "123456";
const VIN = "JTMHV05J604123456";

/** عميل يطلب شمعة أمامية لجازان بالجودة المعطاة فيرجع رمز الطلب */
async function submitJazanOrder(
  browser: Browser,
  phone: string,
  grade: "agency" | "first",
): Promise<string> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const cart = {
    owner: null,
    dirty: false,
    items: [
      {
        item_type: "part",
        item_ref: "headlamp",
        grade,
        quantity: 1,
        vehicle: {
          vehicle_slug: "toyota-camry",
          generation_id: "toyota-camry-xv70",
          label: "تويوتا كامري 2017-2024",
        },
        name: "شمعة أمامية",
        grade_name: grade === "agency" ? "وكالة" : "درجة أولى",
      },
    ],
  };
  await context.addInitScript((v) => {
    if (!window.localStorage.getItem("td-cart"))
      window.localStorage.setItem("td-cart", v);
  }, JSON.stringify(cart));
  const page = await context.newPage();
  await page.goto("/checkout");
  await chooseShipDelivery(page);
  await page.getByRole("textbox", { name: "مدينتك" }).fill("جازان");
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
  await dialog.getByLabel("رقم الجوال").fill(phone);
  await dialog.getByRole("button", { name: "أرسل كود التحقق" }).click();
  await typeCode(dialog, page, CODE);
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
  const code =
    ((await page.locator(".sent-meta").textContent()) ?? "").match(
      /TD-[A-Z0-9-]+/,
    )?.[0] ?? "";
  expect(code).toMatch(/^TD-/);
  await context.close();
  return code;
}

async function adminPage(
  browser: Browser,
  user: "leader" | "supervisor" | "supervisor2",
  code: string,
): Promise<{ page: Page; close: () => Promise<void> }> {
  const context = await browser.newContext({
    viewport: { width: 1180, height: 820 },
  });
  const page = await context.newPage();
  await loginStaff(page, user, { next: `/admin/orders/${code}` });
  return { page, close: () => context.close() };
}

test.describe("معالجة الطلبات: اعتماد طلب قطع لجازان والرسالة", () => {
  test.describe.configure({ mode: "serial" });
  let code = "";

  test("الاعتماد بمبلغ محسوب بلا خانة مبلغ، ورسالة فيها البنود والسياسات، وفتح wa.me لا يبدأ المهلة و«أرسلتها» يبدؤها", async ({
    browser,
  }) => {
    code = await submitJazanOrder(browser, "0500000003", "agency");
    const { page, close } = await adminPage(browser, "supervisor", code);
    await page
      .context()
      .route("https://wa.me/**", (route) =>
        route.fulfill({ status: 200, contentType: "text/html", body: "wa" }),
      );

    await expect(page.getByRole("heading", { level: 1 })).toContainText(code);
    // أسعار البند ثابتة بقفل للمشرف
    await expect(
      page
        .getByRole("region", { name: "البنود" })
        .getByLabel("ثابت من القائد")
        .first(),
    ).toBeAttached();

    await page
      .getByRole("button", { name: "اعتمد الطلب", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: new RegExp(`اعتمد الطلب ${code}`),
    });
    // «اعتمد» لا فيه خانة مبلغ: المبلغ محسوب، والمشرف يختار نوعه فقط (التوصيل كامل فقط)
    await expect(dialog.getByLabel(/المبلغ \(ر\.س\)/)).toHaveCount(0);
    await expect(
      dialog.getByRole("radio", { name: /المبلغ كامل برابط دفع/ }),
    ).toBeChecked();
    await expect(dialog.getByRole("radio")).toHaveCount(1);
    await expect(
      dialog.getByText("طلب التوصيل بالمبلغ كاملاً فقط."),
    ).toBeVisible();
    await dialog.getByRole("button", { name: /^اعتمد الطلب بمبلغ/ }).click();
    await expect(dialog).toBeHidden();

    // مرحلة «معتمد» ورسالة العميل من القالب
    await expect(page.getByText("معتمد، بانتظار الدفع").first()).toBeVisible();
    const message = page.getByLabel(/نص الرسالة/);
    await expect(message).toContainText("شمعة أمامية");
    await expect(message).toContainText("الإجمالي:");
    await expect(message).toContainText("/shipping-policy");
    await expect(message).toContainText("/returns");
    await expect(message).toContainText("روابط الدفع ما تجيك إلا من رقمنا");
    await expect(page.getByText(/حساب الأعمال الرسمي/)).toBeVisible();

    // فتح wa.me يُسجَّل «فُتحت» ولا يبدأ مهلة الدفع
    const popup = page.waitForEvent("popup");
    await page.getByRole("button", { name: "افتح واتساب للعميل" }).click();
    expect((await popup).url()).toMatch(
      /^https:\/\/wa\.me\/966500000003\?text=/,
    );
    await expect(page.getByLabel("سجل الرسائل")).toContainText("فُتحت");
    await expect(page.getByText(/بدأت مهلة الدفع/)).toHaveCount(0);

    // «أرسلتها» يبدأ المهلة
    await page.getByRole("button", { name: /أرسلتها/ }).click();
    await expect(page.getByText(/بدأت مهلة الدفع/)).toBeVisible();
    await expect(page.getByRole("button", { name: /أرسلتها/ })).toHaveCount(0);
    await close();
  });

  test("«استرد» لا يظهر لمشرف بلا صلاحية الاسترداد ويظهر لمن يملكها", async ({
    browser,
  }) => {
    const sup = await adminPage(browser, "supervisor", code);
    await sup.page.getByRole("button", { name: "أكّد الدفع" }).first().click();
    const dialog = sup.page.getByRole("dialog", { name: /أكّد دفع الطلب/ });
    await dialog.getByLabel("رقم المرجع").fill(`E2E-${code}`);
    await dialog.getByRole("button", { name: "أكّد الدفع" }).click();
    await expect(dialog).toBeHidden();
    await expect(sup.page.getByText("مدفوع").first()).toBeVisible();
    await expect(
      sup.page.getByRole("button", { name: "استرد مبلغاً" }),
    ).toBeVisible();
    await sup.close();

    const sup2 = await adminPage(browser, "supervisor2", code);
    await expect(sup2.page.getByRole("heading", { level: 1 })).toContainText(
      code,
    );
    await expect(
      sup2.page.getByRole("button", { name: "ألغِ الطلب" }),
    ).toBeVisible();
    await expect(
      sup2.page.getByRole("button", { name: "استرد مبلغاً" }),
    ).toHaveCount(0);
    await sup2.close();
  });
});

test("بند بلا سعر: المشرف ينتظر، والقائد يسعّر لهذه السيارة، فيعتمد المشرف بالسعر الثابت", async ({
  browser,
}) => {
  const code = await submitJazanOrder(browser, "0500000004", "first");

  const sup = await adminPage(browser, "supervisor", code);
  await expect(
    sup.page.getByText("بانتظار تسعير القائد").first(),
  ).toBeVisible();
  await expect(
    sup.page.getByRole("button", { name: "اعتمد الطلب", exact: true }),
  ).toBeDisabled();
  await sup.close();

  const leader = await adminPage(browser, "leader", code);
  await expect(
    leader.page.getByRole("heading", { name: "بنود تنتظر تسعيرك" }),
  ).toBeVisible();
  await leader.page.getByLabel("السعر (ر.س)").fill("390");
  await leader.page.getByLabel("لمن يُحفظ؟").selectOption("generation");
  await leader.page.getByRole("button", { name: "احفظ السعر" }).click();
  await expect(
    leader.page.getByRole("heading", { name: "بنود تنتظر تسعيرك" }),
  ).toHaveCount(0);
  await leader.close();

  const sup2 = await adminPage(browser, "supervisor", code);
  await expect(
    sup2.page.getByRole("button", { name: "اعتمد الطلب", exact: true }),
  ).toBeEnabled();
  await sup2.page
    .getByRole("button", { name: "اعتمد الطلب", exact: true })
    .click();
  await sup2.page
    .getByRole("dialog")
    .getByRole("button", { name: /^اعتمد الطلب بمبلغ/ })
    .click();
  await expect(
    sup2.page.getByText("معتمد، بانتظار الدفع").first(),
  ).toBeVisible();
  await sup2.close();
});

test("تسليم حجز ميزان بالكشفية يصدر وثيقة الصيانة ويظهر رابطها", async ({
  browser,
}) => {
  // العميل يحجز ميزان أذرعة
  const customerCtx = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const customer = await customerCtx.newPage();
  await loginLocal(customer, "0500000005");
  await customer.goto("/booking?service=alignment");
  await customer
    .locator('.cal-day:not([aria-disabled="true"])')
    .first()
    .click();
  await customer
    .locator(
      'fieldset:has(> legend:text-is("الفترة")) .choice-opt:not(.is-disabled)',
    )
    .first()
    .click();
  await customer
    .locator(
      'fieldset:has(> legend:text-is("الوقت")) .choice-opt:not(.is-disabled)',
    )
    .first()
    .click();
  await pickListVehicle(customer, "هيونداي", "أكسنت", "2017-2023");
  await customer.getByRole("button", { name: "أرسل طلب الحجز" }).click();
  await expect(
    customer.getByRole("heading", { name: "وصل طلبك" }),
  ).toBeVisible();
  const code =
    ((await customer.locator(".sent-meta").textContent()) ?? "").match(
      /TD-[A-Z0-9-]+/,
    )?.[0] ?? "";
  expect(code).toMatch(/^TD-/);
  await customerCtx.close();

  const { page, close } = await adminPage(browser, "supervisor", code);
  // اعتماد بكاش في المركز بالموعد الذي طلبه العميل
  await page.getByRole("button", { name: "اعتمد الطلب", exact: true }).click();
  const approve = page.getByRole("dialog", {
    name: new RegExp(`اعتمد الطلب ${code}`),
  });
  await approve.getByRole("radio", { name: /كاش في المركز/ }).check();
  await approve.getByRole("button", { name: /^اعتمد الطلب بمبلغ/ }).click();
  await expect(approve).toBeHidden();

  // جهّز، ثم ركّب، ثم جاهز
  for (const [button, confirm] of [
    ["جهّز الطلب", "ابدأ التجهيز"],
    ["ابدأ التركيب", "ابدأ التركيب"],
    ["جاهز للاستلام", "اجعل الطلب جاهزاً"],
  ] as const) {
    await page.getByRole("button", { name: button, exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: confirm })
      .click();
    await expect(page.getByRole("dialog")).toBeHidden();
    // الصفحة تتحدث بعد إغلاق النافذة: التالي بمرحلة قديمة يُرفض (stage_mismatch)، فننتظر اختفاء زر المرحلة
    await expect(page.getByRole("button", { name: button, exact: true })).toHaveCount(0);
  }

  // التسليم بالكشفية: زوايا الميزان لعجلة واحدة قبل وبعد
  await page.getByRole("button", { name: "سلّم الطلب" }).click();
  const deliver = page.getByRole("dialog", {
    name: new RegExp(`سلّم الطلب ${code}`),
  });
  await expect(deliver.getByText("زوايا الميزان بالدرجات")).toBeVisible();
  await expect(deliver.getByText("قراءات الكهرباء")).toHaveCount(0);
  for (const [angle, before, after] of [
    ["كامبر", "-1.4", "-0.5"],
    ["تو", "0.3", "0.1"],
  ] as const) {
    await deliver
      .getByLabel(`الأمامية اليسار ${angle} قبل`, { exact: true })
      .fill(before);
    await deliver
      .getByLabel(`الأمامية اليسار ${angle} بعد`, { exact: true })
      .fill(after);
    await deliver
      .getByLabel(`الأمامية اليسار ${angle} الأدنى`, { exact: true })
      .fill("-1");
    await deliver
      .getByLabel(`الأمامية اليسار ${angle} الأعلى`, { exact: true })
      .fill("1");
  }
  await deliver
    .getByRole("button", { name: "سلّم وأصدر وثيقة الصيانة" })
    .click();
  await expect(deliver).toBeHidden();

  await expect(page.getByText("تم التسليم").first()).toBeVisible();
  const link = page.getByRole("link", { name: "وثيقة الصيانة: رابط التحقق" });
  await expect(link).toHaveAttribute("href", /^\/verify\/.+/);
  await expect(page.getByText(/^TD-K-/)).toBeVisible();
  await close();
});
