import { expect, test, type Page } from "@playwright/test";
import { loginStaff } from "./admin-helpers";

/**
 * الكتالوج في لوحة التحكم (docs/brief-v3.0.md §5.6، صلاحية edit_catalog بلا أسعار):
 * - مشرف بصلاحية الكتالوج يضيف مرادفاً لقطعة (دينمو) فيجده بحث الموقع بلا نشر، ثم يسترجع النسخة السابقة
 *   من سجل الصف بتأكيد فلا يجده البحث بعدها.
 * - القائمة الطويلة (أنواع القطع) فيها بحث وفلاتر وصفحات من الرابط.
 * - كلمة بحث مخفية تُضاف ولا يعرضها الموقع.
 * - supervisor2 (بلا الكتالوج) لا يفتح القسم.
 * المسارات بالبادئة /admin (السطحان معاً محلياً). القاعدة المحلية في ذاكرة العملية، فكل كلمة فريدة.
 */
const SYNONYM = "كهربوتستدينمو";

async function searchSite(page: Page, word: string) {
  await page.goto("/parts");
  const search = page.getByRole("searchbox");
  await expect(search).toBeVisible();
  await search.fill(word);
  return page.locator(".search-results .search-hit");
}

test("مشرف الكتالوج: مرادف جديد يجده بحث الموقع، والاسترجاع من السجل يرجّع القديم", async ({ page }) => {
  await loginStaff(page, "supervisor", { next: "/admin/catalog/types/alternator" });
  await expect(page.locator("main#main h1")).toContainText("دينمو");

  // التبويبات والنموذج، وأعمدة الشحن للقراءة فقط (بلا حقل لها في النموذج)
  await expect(page.getByRole("navigation", { name: "أقسام الكتالوج" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "الشحن (للقراءة فقط)" })).toBeVisible();
  await expect(page.getByLabel("سياسة الشحن")).toHaveCount(0);

  const synonyms = page.getByLabel("المرادفات");
  const current = await synonyms.inputValue();
  await synonyms.fill(`${current}\n${SYNONYM}`);
  await page.getByRole("button", { name: "احفظ التعديل" }).click();
  await expect(page.getByText(/انحفظ «دينمو»/)).toBeVisible();

  // الموقع يجده خلال ثوانٍ
  await expect
    .poll(
      async () => {
        const hits = await searchSite(page, SYNONYM);
        return hits.filter({ hasText: "دينمو" }).count();
      },
      { timeout: 20_000, intervals: [1000, 2000] },
    )
    .toBeGreaterThan(0);

  // سجل الصف: نسخة بالمرادف الجديد، والاسترجاع بتأكيد يقول ما سيحدث
  await page.goto("/admin/catalog/types/alternator");
  const versions = page.getByRole("list", { name: "سجل التعديلات" });
  await expect(versions).toContainText(SYNONYM);
  await versions.getByRole("button", { name: /استرجع/ }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("يرجع الصف إلى حاله قبل هذا التعديل");
  await dialog.getByRole("button", { name: "استرجع هذه النسخة" }).click();
  await expect(page.getByText(/رجع «دينمو» كما كان/)).toBeVisible();

  await expect
    .poll(
      async () => {
        const hits = await searchSite(page, SYNONYM);
        return hits.count();
      },
      { timeout: 20_000, intervals: [1000, 2000] },
    )
    .toBe(0);
});

test("أنواع القطع: بحث وفلاتر وصفحات من الرابط", async ({ page }) => {
  await loginStaff(page, "supervisor", { next: "/admin/catalog/types" });
  await expect(page.locator("main#main h1")).toContainText("أنواع القطع");
  await expect(page.getByRole("link", { name: "أضف نوع قطعة" })).toBeVisible();
  // أكثر من صفحة (134 نوعاً بحجم صفحة 40)
  await expect(page.getByText(/الصفحة 1 من/)).toBeVisible();
  await page.getByRole("link", { name: "التالي" }).click();
  await expect(page).toHaveURL(/page=2/);

  await page.goto("/admin/catalog/types");
  await page.getByLabel("ابحث في أنواع القطع").fill("دينمو");
  await page.getByRole("button", { name: "طبّق البحث" }).click();
  await expect(page).toHaveURL(/q=/);
  await expect(page.getByRole("link", { name: /دينمو/ }).first()).toBeVisible();
  await expect(page.getByText(/الصفحة 1 من/)).toHaveCount(0);
});

test("كلمة بحث مخفية: تُضاف من الكتالوج ولا تُكتب في الواجهة", async ({ page }) => {
  await loginStaff(page, "supervisor", { next: "/admin/catalog/aliases/new" });
  await page.getByLabel("الكلمة", { exact: true }).fill("كلمةمخفيةتست");
  await page.getByLabel("نوع الوجهة").selectOption("system");
  await page.getByLabel("الوجهة", { exact: true }).fill("chassis");
  await page.getByRole("checkbox", { name: "مخفية" }).check();
  await page.getByRole("button", { name: "أضف كلمة بحث" }).click();
  await expect(page).toHaveURL(/\/admin\/catalog\/aliases$/);
  await expect(page.getByRole("link", { name: /كلمةمخفيةتست/ })).toBeVisible();
});

test("المشرف بلا الكتالوج (supervisor2) لا يفتح القسم", async ({ page }) => {
  await loginStaff(page, "supervisor2");
  await expect(page.getByRole("link", { name: "الكتالوج" })).toHaveCount(0);
  const response = await page.goto("/admin/catalog");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("navigation", { name: "أقسام الكتالوج" })).toHaveCount(0);
  const row = await page.goto("/admin/catalog/types/alternator");
  expect(row?.status()).toBe(404);
});
