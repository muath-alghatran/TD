import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { loginLocal } from "./flows-helpers";
import { loginStaff, type LocalStaffUser } from "./admin-helpers";
import { seedAvailable, seedOrder } from "./orders-helpers";

/**
 * قرار الإرجاع من لوحة التحكم (برومت v3.0 §4.5 و§8 «التقييم والإرجاع» و«الصلاحيات»، والملحق ب 5.7 و6.2،
 * والقرار 369): طلب الإرجاع يوصل من العميل، ويقرر فيه من يملك الاعتماد، ويستلم القطعة ويفحصها من يملك الشحن،
 * والاسترداد لصاحب صلاحيته، والعدول للقائد وحده. والعميل يقرأ الحالة والملاحظة في «طلباتي».
 *
 * البيانات من القاعدة المحلية: العميل 0500000006 بالكود 123456، وكل اختبار يبذر طلبه المسلَّم بنفسه
 * (شمعة بسعر الاختبار 450 ر.س مدفوعة). الموظفون: supervisor2 بلا الاسترداد، وsupervisor بكل الصلاحيات، والقائد.
 */

const PHONE = "0500000006";

interface SeededReturn {
  id: string;
  code: string;
  receipt: string;
}

/** العميل يبذر طلب قطعة مسلَّماً ويطلب إرجاعه. بلا kind يبقى النوع الافتراضي (عدول) */
async function customerReturn(browser: Browser, kind?: { label: string; reason: string }): Promise<SeededReturn | null> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await loginLocal(page, PHONE);
  // البذر يلزمه عميل داخل برقم اختبار: يُفحص بعد الدخول لا قبله
  if (!(await seedAvailable(page))) {
    await context.close();
    return null;
  }
  const order = await seedOrder(page, "delivered_pickup");
  await page.goto(`/orders/${order.id}/return`);
  await expect(page.getByRole("heading", { level: 1, name: "إرجاع أو بلاغ تلف" })).toBeVisible();
  if (kind) {
    await page.getByRole("group", { name: "وش تبي؟" }).getByText(kind.label, { exact: true }).click();
    await page.getByLabel("وش المشكلة؟").fill(kind.reason);
  }
  await page.locator(".return-lines input[type=checkbox]").first().check();
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "وصل طلبك" })).toBeVisible();
  const receipt = (await page.getByTestId("return-receipt").textContent())?.trim() ?? "";
  expect(receipt).toMatch(/^TD-R-\d{5}$/);
  await context.close();
  return { id: order.id, code: order.code, receipt };
}

/** صفحة الإرجاع في اللوحة بجلسة الموظف، وبطاقة هذا الإيصال */
async function openReturns(browser: Browser, user: LocalStaffUser, receipt: string): Promise<{ page: Page; card: Locator; close: () => Promise<void> }> {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const page = await context.newPage();
  await loginStaff(page, user, { next: "/admin/shipping/returns" });
  const card = page.locator(".adm-sh-ret").filter({ hasText: receipt });
  await expect(card).toHaveCount(1);
  return { page, card, close: () => context.close() };
}

/** يؤكد نافذة التأكيد المفتوحة بزرها (وخانة الإقرار إن وُجدت) وينتظر إغلاقها */
async function confirmDialog(page: Page, button: string, acknowledge?: string): Promise<void> {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  if (acknowledge) await dialog.getByLabel(acknowledge).check();
  await dialog.getByRole("button", { name: button, exact: true }).click();
  await expect(dialog).toBeHidden();
}

/** ما يقرؤه العميل عن إرجاعه في صفحة طلبه */
async function customerSees(browser: Browser, orderId: string, status: string | RegExp, note?: string): Promise<void> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await loginLocal(page, PHONE);
  await page.goto(`/orders/${orderId}`);
  await expect(page.locator(".req-return-status")).toHaveText(status);
  if (note) await expect(page.locator(".req-return-note")).toHaveText(note);
  // بلا ملاحظة متوقعة لا تُعرض ملاحظة: تعليمات الإرسال تختفي بعد الاسترداد
  else await expect(page.locator(".req-return-note")).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await context.close();
}

test("خطأ منا: موافقة واستلام وفحص بلا صلاحية الاسترداد، ثم الاسترداد بصلاحيته، والعميل يقرأ كل مرحلة", async ({ browser }) => {
  test.setTimeout(180_000);
  const ret = await customerReturn(browser, { label: "خطأ من عندنا", reason: "وصلتني قطعة غير المطلوبة" });
  test.skip(!ret, "البذر متاح على القاعدة المحلية فقط");
  if (!ret) return;
  await customerSees(browser, ret.id, "وصلنا طلبك، وننتظر القرار");

  // مشرف بلا الاسترداد: يقرر ويستلم ويفحص، ولا يرى الاسترداد
  const sup2 = await openReturns(browser, "supervisor2", ret.receipt);
  await expect(sup2.card).toContainText("بانتظار القرار");
  await expect(sup2.card).toContainText("خطأ منا");
  await expect(sup2.card.getByRole("list", { name: "بنود الإرجاع" })).toContainText("شمعة");
  await expect(sup2.card).toContainText("سبب العميل: وصلتني قطعة غير المطلوبة");
  await expect(sup2.card.getByRole("link", { name: ret.code })).toHaveAttribute("href", `/admin/orders/${ret.code}`);
  // الرفض يلزمه سبب
  await expect(sup2.card.getByRole("button", { name: "ارفض الإرجاع" })).toBeDisabled();
  await sup2.card.getByLabel("ملاحظة للعميل").fill("أرسلها مع نقل المدن على حسابنا");
  await sup2.card.getByRole("button", { name: "وافق على الإرجاع" }).click();
  await confirmDialog(sup2.page, "وافق على الإرجاع");
  await expect(sup2.card).toContainText("موافق عليه");
  await expect(sup2.card).toContainText("ملاحظة القرار للعميل: أرسلها مع نقل المدن على حسابنا");
  await expect(sup2.card.getByRole("button", { name: "سجّل الاسترداد" })).toHaveCount(0);
  await expect(sup2.card.getByRole("group", { name: "تعويض بلا إرجاع" })).toHaveCount(0);

  await sup2.card.getByRole("button", { name: "وصلت القطعة" }).click();
  await confirmDialog(sup2.page, "وصلت، سجّل الاستلام");
  await expect(sup2.card).toContainText("وصلت القطعة");
  await sup2.card.getByRole("radio", { name: /سليمة، ترجع للمخزون/ }).check();
  await sup2.card.getByRole("button", { name: "سجّل نتيجة الفحص" }).click();
  await confirmDialog(sup2.page, "سجّل نتيجة الفحص");
  await expect(sup2.card).toContainText("تم الفحص");
  // بعد تسجيل الفحص: نتيجته مقروءة، وتصحيحه للقائد وحده
  await expect(sup2.card).toContainText("النتيجة: سليمة، ترجع للمخزون · الشحن على المركز");
  await expect(sup2.card.getByRole("button", { name: "سجّل نتيجة الفحص" })).toHaveCount(0);
  await expect(sup2.card.getByRole("button", { name: "سجّل الاسترداد" })).toHaveCount(0);
  await expect(sup2.card.getByRole("group", { name: "الاسترداد", exact: true })).toHaveCount(0);
  await sup2.close();
  await customerSees(browser, ret.id, "فحصنا القطعة", "أرسلها مع نقل المدن على حسابنا");

  // صاحب صلاحية الاسترداد يسجّله بعد الفحص
  const sup = await openReturns(browser, "supervisor", ret.receipt);
  const refund = sup.card.getByRole("group", { name: "الاسترداد", exact: true });
  await expect(refund).toBeVisible();
  const save = refund.getByRole("button", { name: "سجّل الاسترداد" });
  await expect(save).toBeDisabled();
  await refund.getByLabel(/مبلغ الاسترداد/).fill("450");
  await expect(save).toBeEnabled();
  await save.click();
  await confirmDialog(sup.page, "سجّل الاسترداد", "فهمت أن الاسترداد يُسجَّل نهائياً ولا يُتراجع عنه");
  await expect(sup.card).toContainText("تم الاسترداد");
  await expect(sup.card).toContainText("المسترد: 450 ر.س");
  await expect(sup.card.getByRole("button", { name: "سجّل الاسترداد" })).toHaveCount(0);
  await expect(sup.card.getByRole("button", { name: "أغلق بلا استرداد" })).toHaveCount(0);
  // السجل في صفحة الطلب
  await sup.page.goto(`/admin/orders/${ret.code}`);
  await expect(sup.page.locator("main#main")).toContainText("استرداد الإرجاع");
  await sup.close();
  await customerSees(browser, ret.id, /^تم الاسترداد/);
});

test("العدول: المشرف يوافق والاسترداد للقائد وحده، والرفض بسببه يقرؤه العميل", async ({ browser }) => {
  test.setTimeout(180_000);
  const ret = await customerReturn(browser);
  test.skip(!ret, "البذر متاح على القاعدة المحلية فقط");
  if (!ret) return;

  // المشرف يملك الاسترداد، لكن العدول ومن يتحمل شحنه للقائد
  const sup = await openReturns(browser, "supervisor", ret.receipt);
  await expect(sup.card).toContainText("من يتحمل شحن العدول يحدده القائد.");
  await expect(sup.card.getByLabel("من يتحمل شحن الإرجاع")).toHaveCount(0);
  await sup.card.getByRole("button", { name: "وافق على الإرجاع" }).click();
  await confirmDialog(sup.page, "وافق على الإرجاع");
  await expect(sup.card).toContainText("موافق عليه");
  await expect(sup.card).toContainText("استرداد العدول ومن يتحمل شحنه يقررهما القائد.");
  await expect(sup.card.getByRole("button", { name: "سجّل الاسترداد" })).toHaveCount(0);
  await sup.close();
  await customerSees(browser, ret.id, "وافقنا على الإرجاع");

  // القائد: يسجّل المبلغ ومن يتحمل الشحن
  const leader = await openReturns(browser, "leader", ret.receipt);
  const refund = leader.card.getByRole("group", { name: "تعويض بلا إرجاع" });
  await refund.getByLabel(/مبلغ الاسترداد/).fill("400");
  await refund.getByRole("button", { name: "سجّل الاسترداد" }).click();
  await confirmDialog(leader.page, "سجّل الاسترداد", "فهمت أن الاسترداد يُسجَّل نهائياً ولا يُتراجع عنه");
  await expect(leader.card).toContainText("تم الاسترداد");
  await expect(leader.card).toContainText("المسترد: 400 ر.س");
  // بلا فحص لا سطر نتيجة فارغ: من يتحمل الشحن وحده
  await expect(leader.card).toContainText("الشحن على العميل");
  await expect(leader.card).not.toContainText("النتيجة:");
  await leader.close();
  await customerSees(browser, ret.id, /^تم الاسترداد/);

  // الرفض بسببه
  const second = await customerReturn(browser);
  if (!second) return;
  const again = await openReturns(browser, "supervisor2", second.receipt);
  await again.card.getByLabel("ملاحظة للعميل").fill("القطعة مركّبة ومستعملة");
  await again.card.getByRole("button", { name: "ارفض الإرجاع" }).click();
  await confirmDialog(again.page, "ارفض الإرجاع", "فهمت أن هذا الإجراء نهائي");
  await expect(again.card).toContainText("مرفوض");
  await expect(again.card.getByRole("button", { name: "وافق على الإرجاع" })).toHaveCount(0);
  await again.close();
  await customerSees(browser, second.id, "ما قُبل الإرجاع", "القطعة مركّبة ومستعملة");
});
