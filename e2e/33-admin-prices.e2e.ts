import { expect, test } from "@playwright/test";
import { loginStaff } from "./admin-helpers";

/**
 * قسم الأسعار (برومت v3.0 §5.4): للقائد وحده. بيانات الاختبار المحلية: دينمو وكالة بسعر عام 850 وتخصيص
 * لجيل لاندكروزر J200 بـ1,200. القائد يراها ويعدّل بتأكيد يعرض القديم والجديد ثم يتراجع، والعميل بجيل
 * J200 يرى التخصيص في سلته وبجيل آخر (كامري) يرى العام، والمشرف لا يفتح /admin/prices.
 */
const J200 = { vehicle_slug: "toyota-land-cruiser", generation_id: "toyota-land-cruiser-j200", label: "تويوتا لاندكروزر 2008-2021" };
const CAMRY = { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "تويوتا كامري 2017-2024" };

test("القائد: صفحة الدينمو بسعرها العام وتخصيص J200، وتعديل بتأكيد القديم والجديد ثم تراجع", async ({ page }) => {
  await loginStaff(page, "leader", { next: "/admin/prices" });
  await expect(page.getByRole("navigation", { name: "أقسام الأسعار" })).toBeVisible();
  for (const tab of ["القطع", "شغل اليد", "المفاتيح والتصفية", "السطحة", "الشحن", "طلبات التسعير", "Excel", "التكلفة والهامش", "الضمان"]) {
    await expect(page.getByRole("navigation", { name: "أقسام الأسعار" }).getByRole("link", { name: new RegExp(`^${tab}`) })).toBeVisible();
  }

  await page.getByRole("link", { name: "دينمو", exact: true }).first().click();
  await expect(page).toHaveURL(/\/admin\/prices\/parts\/alternator/);
  await expect(page.locator("main#main h1")).toContainText("دينمو");
  await expect(page.getByRole("heading", { name: "تخصيصات السيارات" })).toBeVisible();
  await expect(page.getByRole("list", { name: /تخصيصات/ })).toContainText("1,200");

  // تعديل السعر العام: التأكيد يعرض القديم والجديد
  await page.getByRole("button", { name: "عدّل سعر دينمو · وكالة" }).click();
  await page.getByLabel("السعر بالريال").first().fill("860");
  await page.getByRole("button", { name: "راجع التغيير" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("850 ر.س");
  await expect(dialog).toContainText("860 ر.س");
  await dialog.getByRole("button", { name: "احفظ التغيير" }).click();
  await expect(page.getByText(/انحفظ دينمو · وكالة/)).toBeVisible();
  await expect(page.locator(".adm-grade-cell", { hasText: "وكالة" })).toContainText("860");

  // السجل يسجل التغيير، والتراجع يعيد القيمة
  await expect(page.getByRole("list", { name: "سجل تغييرات السعر" })).toContainText("860");
  await page.getByRole("button", { name: "تراجع" }).click();
  await expect(page.locator(".adm-grade-cell", { hasText: "وكالة" })).toContainText("850");
});

test("السعر العام والتخصيص عند العميل: جيل J200 يرى 1,200 وكامري يرى 850", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const lines = (vehicle: typeof J200 | typeof CAMRY) => [
    { item_type: "part", item_ref: "alternator", grade: "agency", quantity: 1, vehicle, name: "دينمو", grade_name: "وكالة" },
  ];
  for (const [vehicle, price] of [
    [J200, "1,200"],
    [CAMRY, "850"],
  ] as const) {
    const page = await context.newPage();
    await page.addInitScript((value) => window.localStorage.setItem("td-cart", value), JSON.stringify({ owner: null, items: lines(vehicle), dirty: false }));
    await page.goto("/cart");
    await expect(page.locator(".cart-line", { hasText: "دينمو" })).toContainText(price);
    await page.close();
  }
  await context.close();
});

test("المشرف لا يفتح قسم الأسعار", async ({ page }) => {
  await loginStaff(page, "supervisor");
  // الصفحة لها loading.tsx فيبدأ البث قبل notFound: الحالة قد تكون 200 والمحتوى «غير موجودة»، والمهم ألا يصل شيء من القسم
  await page.goto("/admin/prices");
  await expect(page.getByRole("navigation", { name: "أقسام الأسعار" })).toHaveCount(0);
  await expect(page.locator("body")).toContainText(/الصفحة غير متاحة/);
  await expect(page.locator("body")).not.toContainText("أسعار القطع");
  await page.goto("/admin/prices/costs");
  await expect(page.locator("body")).toContainText(/الصفحة غير متاحة/);
  await expect(page.locator("body")).not.toContainText("سعر الشراء");
});

test("القائد: السطحة تبدأ بلا شرائح، والتكلفة والضمان وطلبات التسعير تفتح", async ({ page }) => {
  await loginStaff(page, "leader", { next: "/admin/prices/tow" });
  await expect(page.getByText("ما عرّفت شرائح السطحة بعد")).toBeVisible();
  for (const [path, heading] of [
    ["/admin/prices/costs", "التكلفة والهامش"],
    ["/admin/prices/warranty", "الضمان"],
    ["/admin/prices/requests", "طلبات التسعير"],
    ["/admin/prices/labor", "أسعار شغل اليد"],
    ["/admin/prices/keys", "المفاتيح والتصفية"],
  ] as const) {
    await page.goto(path);
    await expect(page.locator("main#main h1")).toContainText(heading);
  }
});
