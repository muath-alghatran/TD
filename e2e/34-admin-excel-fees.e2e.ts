import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { readXlsx, writeXlsx, type XlsxCell } from "../src/lib/xlsx";
import { loginStaff } from "./admin-helpers";

/**
 * صفّا Excel والشحن من أسعار اللوحة (برومت v3.0 §5.4، للقائد وحده): تصدير الأسعار ملفاً، وتعديل 10 صفوف فيه
 * بمساعد يقرأ ويكتب بنفس src/lib/xlsx، ثم الاستيراد ومعاينة الفروقات والاعتماد وظهور التغييرات في سجل القطعة.
 * ثم رسوم الشحن: شريحة وزن جديدة لمنطقة تظهر في حاسبة الرسوم (شمعة لجازان: كرتون 70×40×35 = 19.6 كجم
 * بمعامل 5000 يقرّب إلى 20 كجم). والمشرف لا يفتح الصفحتين.
 */
const HEADERS = ["نوع البند", "المرجع", "الاسم", "الجودة", "الجيل", "السعر (ريال)", "الضمان (أشهر)", "التوفر"];
/** مجلد بمسار لاتيني: مسار مخرجات Playwright يحمل عنوان الاختبار العربي، ولا يرفع المتصفح ملفاً منه */
function asciiFile(name: string): string {
  return join(mkdtempSync(join(tmpdir(), "td-xlsx-")), name);
}
const COL = Object.fromEntries(HEADERS.map((h, i) => [h, i])) as Record<string, number>;

test("Excel: تصدير، تعديل 10 صفوف، استيراد، معاينة الفروقات، اعتماد، والتغييرات في السجل", async ({ page }, testInfo) => {
  await loginStaff(page, "leader", { next: "/admin/prices/excel" });
  await expect(page.locator("main#main h1")).toContainText("أسعار Excel");

  // 1. التصدير
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /نزّل ملف الأسعار/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/^trust-drive-prices-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const exported = testInfo.outputPath("exported.xlsx");
  await download.saveAs(exported);
  const rows: XlsxCell[][] = readXlsx(new Uint8Array(readFileSync(exported))).sheets[0].rows.map((r) => [...r]);
  expect(rows[0]).toEqual(HEADERS);
  expect(rows.length).toBeGreaterThan(11);

  // 2. تعديل 10 صفوف قطع عامة (بلا جيل)
  const targets = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row, index }) => index > 0 && row[COL["نوع البند"]] === "قطعة" && !row[COL["الجيل"]])
    .slice(0, 10);
  expect(targets).toHaveLength(10);
  targets.forEach(({ row }, n) => {
    row[COL["السعر (ريال)"]] = 1001 + n;
    row[COL["الضمان (أشهر)"]] = 6;
  });
  const edited = asciiFile("edited.xlsx");
  writeFileSync(edited, writeXlsx([{ name: "الأسعار", rows }]));
  const firstRef = String(targets[0].row[COL["المرجع"]]);

  // 3. الاستيراد ومعاينة الفروقات
  await page.locator('input[name="prices-file"]').setInputFiles(edited);
  await expect(page.getByRole("heading", { name: /3\. راجع الفروقات/ })).toBeVisible();
  const summary = page.getByRole("group", { name: "ملخص الملف" }).or(page.getByLabel("ملخص الملف"));
  await expect(summary).toContainText("تتغير");
  await expect(page.getByRole("table", { name: /الفروقات/ }).locator("tbody tr")).toHaveCount(10);
  await expect(page.getByRole("table", { name: /الفروقات/ })).toContainText("1,001 ر.س");
  await expect(page.getByRole("table", { name: /الفروقات/ })).toContainText("6 شهر");

  // 4. الاعتماد بتأكيد يقول ما سيحدث
  await page.getByRole("button", { name: "اعتمد 10 تغييراً" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("دفعة واحدة");
  await expect(dialog).toContainText("الطلبات المعتمدة ما تتغير");
  await dialog.getByRole("button", { name: "اعتمد 10 تغييراً" }).click();
  await expect(page.getByText("انعتمدت الدفعة").first()).toBeVisible();

  // 5. التغيير في سجل القطعة بمصدر Excel
  await page.goto(`/admin/prices/parts/${encodeURIComponent(firstRef)}`);
  const history = page.getByRole("list", { name: "سجل تغييرات السعر" });
  await expect(history).toContainText("1,001");
  await expect(history).toContainText("استيراد Excel");

  // إعادة رفع نفس الملف: ما فيه فروقات
  await page.goto("/admin/prices/excel");
  await page.locator('input[name="prices-file"]').setInputFiles(edited);
  await expect(page.getByText("الملف مطابق للأسعار الحالية")).toBeVisible();
  await expect(page.getByRole("button", { name: /اعتمد 0 تغييراً/ })).toBeDisabled();
});

test("Excel: ملف فيه أخطاء يُعرض بصفوفه ولا يُعتمد", async ({ page }) => {
  await loginStaff(page, "leader", { next: "/admin/prices/excel" });
  const bad = asciiFile("bad.xlsx");
  writeFileSync(
    bad,
    writeXlsx([
      {
        name: "الأسعار",
        rows: [
          HEADERS,
          ["قطعة", "no-such-part", "", "وكالة", "", 100, "", ""],
          ["قطعة", "alternator", "", "وكالة", "", -5, "", ""],
        ],
      },
    ]),
  );
  await page.locator('input[name="prices-file"]').setInputFiles(bad);
  const errors = page.getByRole("list", { name: "أخطاء الملف" });
  await expect(errors).toContainText("no-such-part");
  await expect(errors).toContainText("سالب");
  await expect(page.getByRole("button", { name: /^اعتمد/ })).toBeDisabled();
});

test("رسوم الشحن: شريحة وزن جديدة لمنطقة تظهر في حاسبة الرسوم، وشمعة لجازان 19.6 كجم تقرّب 20", async ({ page }) => {
  await loginStaff(page, "leader", { next: "/admin/prices/fees" });
  await expect(page.locator("main#main h1")).toContainText("رسوم الشحن");
  await expect(page.getByRole("link", { name: "عدّل هذي القيم من الإعدادات" })).toHaveAttribute("href", /\/settings$/);

  const calc = page.locator(".adm-fe-calc");
  await calc.getByLabel("المدينة").selectOption({ label: "جازان" });
  await calc.getByLabel("القطعة 1").selectOption({ label: "شمعة أمامية" });
  const result = page.getByTestId("fee-calc-result");
  await expect(page.getByTestId("fee-calc-chargeable")).toHaveText("20 كجم");
  await expect(result).toContainText("19.6 كجم");
  await expect(result).toContainText("حتى 20 كجم");
  await expect(result).toContainText("60 ر.س");

  // حذف شريحة 20 كجم: الوزن المحتسب 20 ينتقل لشريحة 30
  const south = page.getByRole("listitem", { name: /منطقة الجنوب/ });
  await south.getByRole("button", { name: /احذف شريحة.*الطرود حتى 20 كجم/ }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("ما فيه تراجع");
  await dialog.getByLabel("فهمت أن الشريحة تنحذف").check();
  await dialog.getByRole("button", { name: "احذف الشريحة" }).click();
  await expect(result).toContainText("حتى 30 كجم");
  await expect(result).toContainText("80 ر.س");

  // شريحة جديدة للمنطقة نفسها: حتى 20 كجم برسم 58 تظهر في الحاسبة فور حفظها
  const form = south.getByRole("form", { name: /شريحة جديدة.*الطرود/ });
  await form.getByLabel("حتى (كجم)").fill("20");
  await form.getByLabel("الرسم (ر.س)").fill("58");
  await form.getByRole("button", { name: "أضف شريحة الطرود" }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("20 كجم");
  await expect(dialog).toContainText("58 ر.س");
  await dialog.getByRole("button", { name: "أضف الشريحة" }).click();
  await expect(south.getByRole("table", { name: /شرائح الطرود/ })).toContainText("58 ر.س");
  await expect(result).toContainText("حتى 20 كجم");
  await expect(result).toContainText("58 ر.س");

  // إعادة الرسم إلى 60 حتى لا تتأثر بقية الاختبارات
  await south.getByRole("button", { name: /عدّل شريحة.*الطرود حتى 20 كجم/ }).click();
  await south.getByLabel("الرسم (ر.س)").first().fill("60");
  await south.getByRole("button", { name: "راجع التعديل" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "احفظ الشريحة" }).click();
  await expect(result).toContainText("60 ر.س");
});

test("المشرف لا يفتح صفحتي Excel والشحن", async ({ page }) => {
  await loginStaff(page, "supervisor");
  for (const path of ["/admin/prices/excel", "/admin/prices/fees"]) {
    // الصفحة بـloading.tsx فتبدأ البث قبل notFound: المهم صفحة «غير متاحة» بلا محتوى القسم
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "الصفحة غير متاحة" })).toBeVisible();
    await expect(page.getByRole("button", { name: /نزّل ملف الأسعار/ })).toHaveCount(0);
  }
});
