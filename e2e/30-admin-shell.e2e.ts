import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * هيكل لوحة التحكم (docs/brief-v3.0.md §5.1): القائمة الجانبية على الآيباد بالعرض (1180) وطيّها
 * المحفوظ على الجهاز، والتنقل بلوحة المفاتيح، والبحث الشامل بـ Ctrl+K و«/»، والشريط السفلي و«المزيد»
 * على الجوال (390)، والقسم الذي ليس للموظف لا يظهر ولا يُفتح برابطه.
 *
 * يدخل بموظف الاختبار المحلي (src/lib/db/local/fixtures.ts): «supervisor» بكل الصلاحيات القابلة للمنح
 * وبلا تطبيق تحقق. على رابط معاينة بقاعدة Supabase: E2E_STAFF_USER وE2E_STAFF_PASSWORD لحساب مشرف.
 * المسارات بالبادئة /admin (السطح both محلياً، أو site).
 */

const USER = process.env.E2E_STAFF_USER ?? "supervisor";
const PASSWORD = process.env.E2E_STAFF_PASSWORD ?? "local-test-supervisor";

/** أقسام المشرف بكل الصلاحيات القابلة للمنح، بترتيب البرومت (بلا الأسعار والمستخدمين والإعدادات) */
const SUPERVISOR_SECTIONS = ["اليوم", "الطلبات", "المواعيد", "الشحن", "العملاء", "الكتالوج", "المحتوى", "التقارير"];
const LEADER_ONLY = ["الأسعار", "المستخدمون", "الإعدادات"];

async function loginStaff(page: Page, next = "/admin"): Promise<void> {
  await page.goto(`/admin/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("اسم المستخدم").fill(USER);
  await page.getByLabel("كلمة المرور").fill(PASSWORD);
  await page.getByRole("button", { name: /دخول اللوحة/ }).click();
  await page.waitForURL((url) => url.pathname === next);
  await expect(page.locator("main#main h1")).toBeVisible();
}

function rail(page: Page): Locator {
  return page.getByRole("navigation", { name: "أقسام لوحة التحكم" });
}

function palette(page: Page): Locator {
  return page.getByRole("dialog", { name: "البحث الشامل" });
}

/** يضغط Tab حتى يصل التركيز لعنصر باسمه (أو يفشل بعد max ضغطة) */
async function tabTo(page: Page, name: string, max = 30): Promise<void> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el ? (el.getAttribute("aria-label") ?? el.textContent ?? "").trim() : "";
    });
    if (focused === name) return;
  }
  throw new Error(`لم يصل التركيز إلى «${name}» بلوحة المفاتيح`);
}

async function noHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "لا تمرير أفقي").toBeLessThanOrEqual(0);
}

test.describe("الآيباد بالعرض 1180: القائمة الجانبية", () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  test("أقسام المشرف بالترتيب، والقسم الحالي معلَّم، والتنقل بلوحة المفاتيح", async ({ page }) => {
    await loginStaff(page);
    await expect(page.locator("main#main")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1, name: "اليوم" })).toBeVisible();

    const links = rail(page).getByRole("link");
    const names = (await links.allTextContents()).map((t) => t.trim());
    expect(names.slice(0, SUPERVISOR_SECTIONS.length)).toEqual(SUPERVISOR_SECTIONS);
    for (const hidden of LEADER_ONLY) await expect(rail(page).getByRole("link", { name: hidden, exact: true })).toHaveCount(0);
    await expect(rail(page).getByRole("link", { name: "اليوم", exact: true })).toHaveAttribute("aria-current", "page");

    // الشريط السفلي للجوال غير ظاهر هنا
    await expect(page.locator(".adm-tabbar")).toBeHidden();

    // بلوحة المفاتيح من أول الصفحة (رابط التخطي ثم الشعار ثم الأقسام) إلى «الطلبات» ثم Enter
    await page.goto("/admin");
    await tabTo(page, "الطلبات");
    const focusRing = await page.evaluate(() => getComputedStyle(document.activeElement as Element).outlineStyle);
    expect(focusRing, "حلقة التركيز ظاهرة").not.toBe("none");
    await page.keyboard.press("Enter");
    await page.waitForURL((url) => url.pathname === "/admin/orders");
    await expect(page.getByRole("heading", { level: 1, name: "الطلبات" })).toBeVisible();
    await expect(rail(page).getByRole("link", { name: "الطلبات", exact: true })).toHaveAttribute("aria-current", "page");
    await noHorizontalScroll(page);
  });

  test("طي القائمة محفوظ على الجهاز، والأسماء باقية لقارئ الشاشة", async ({ page }) => {
    await loginStaff(page);
    const panel = page.locator("#adm-rail");
    expect((await panel.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(240);

    await page.getByRole("button", { name: "اطوِ القائمة" }).click();
    await expect(page.getByRole("button", { name: "افرد القائمة" })).toHaveAttribute("aria-expanded", "false");
    expect((await panel.boundingBox())?.width ?? 999).toBeLessThanOrEqual(80);
    await expect(rail(page).getByRole("link", { name: "الطلبات", exact: true })).toBeVisible();

    await page.reload();
    expect((await panel.boundingBox())?.width ?? 999, "بعد إعادة التحميل تبقى مطوية").toBeLessThanOrEqual(80);
    await page.getByRole("button", { name: "افرد القائمة" }).click();
    expect((await panel.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(240);
  });

  test("القسم الذي ليس للمشرف لا يُفتح برابطه المباشر", async ({ page }) => {
    await loginStaff(page);
    // صفحة القسم تُبث بعد هيكل التحميل (loading.tsx)، فيبقى رمز الحالة 200 ويُرسم «غير موجود» مكانها
    for (const [path, title] of [
      ["/admin/prices", "الأسعار"],
      ["/admin/users", "المستخدمون"],
      ["/admin/settings", "الإعدادات"],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "الصفحة غير متاحة" }), path).toBeVisible();
      await expect(page.getByRole("heading", { level: 1, name: title })).toHaveCount(0);
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    }
  });

  test("البحث الشامل: Ctrl+K و«/» يفتحانه، والأسهم وEnter تنقل، وEscape يغلق", async ({ page }) => {
    await loginStaff(page);

    const dialog = palette(page);
    // الاختصار قبل ترطيب الصفحة يضيع: يُعاد حتى تفتح النافذة
    await expect(async () => {
      await page.keyboard.press("Control+k");
      await expect(dialog).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    const box = dialog.getByRole("combobox");
    await expect(box).toBeFocused();
    // بلا نص: الأقسام للتنقل السريع
    await expect(dialog.getByRole("option")).toHaveCount(SUPERVISOR_SECTIONS.length);

    await box.fill("مواعيد");
    await expect(dialog.getByRole("option", { name: /المواعيد/ })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await page.waitForURL((url) => url.pathname === "/admin/appointments");
    await expect(dialog).toBeHidden();

    // «/» خارج حقول الكتابة، ورمز الطلب يُفهم بصيغته الموحدة
    await page.locator("main#main h1").click();
    await page.keyboard.press("/");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("combobox").fill("td 42");
    await expect(dialog.getByText("رمز طلب: TD-00042")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // الأسهم تنقل بين النتائج والتركيز باقٍ في الخانة
    await page.getByRole("button", { name: /ابحث برمز الطلب/ }).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await expect(dialog.getByRole("option").nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(dialog.getByRole("combobox")).toBeFocused();
    await page.keyboard.press("Control+k");
    await expect(dialog).toBeHidden();
  });

  test("قائمة المستخدم: الاسم والدور، وتبديل الوضع الليلي", async ({ page }) => {
    await loginStaff(page);
    await page.getByLabel(/^حسابك:/).click();
    await expect(page.getByText("المشرف", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "تغيير كلمة المرور" })).toBeVisible();
    const theme = page.getByRole("switch", { name: "الوضع الليلي" });
    await theme.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", /dark|light/);
    await expect(page.getByRole("button", { name: "خروج" })).toBeVisible();
  });
});

test.describe("الجوال 390: الشريط السفلي", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("اليوم والطلبات والمواعيد والمزيد ثابتة أسفل الشاشة، و«المزيد» يفتح بقية الأقسام", async ({ page }) => {
    await loginStaff(page);
    await expect(rail(page)).toBeHidden();

    const bar = page.getByRole("navigation", { name: "التنقل في اللوحة" });
    await expect(bar).toBeVisible();
    const items = bar.locator(".tab");
    expect((await items.allTextContents()).map((t) => t.replace(/،.*$/, "").trim())).toEqual(["اليوم", "الطلبات", "المواعيد", "المزيد"]);

    const box = await bar.boundingBox();
    expect(box && Math.round(box.y + box.height)).toBe(844);
    for (const item of await items.all()) {
      const r = await item.boundingBox();
      expect(r?.height ?? 0, "هدف لمس 44 على الأقل").toBeGreaterThanOrEqual(44);
    }

    // يبقى ثابتاً مع التمرير
    await page.evaluate(() => window.scrollTo(0, 2000));
    expect(Math.round(((await bar.boundingBox())?.y ?? 0) + ((await bar.boundingBox())?.height ?? 0))).toBe(844);

    await bar.getByRole("link", { name: "الطلبات" }).click();
    await page.waitForURL((url) => url.pathname === "/admin/orders");
    await expect(bar.getByRole("link", { name: "الطلبات" })).toHaveAttribute("aria-current", "page");

    await bar.getByRole("button", { name: /المزيد/ }).click();
    const sheet = page.getByRole("dialog", { name: "المزيد" });
    await expect(sheet).toBeVisible();
    for (const name of ["الشحن", "العملاء", "الكتالوج", "المحتوى", "التقارير"]) await expect(sheet.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
    for (const name of LEADER_ONLY) await expect(sheet.getByRole("link", { name: new RegExp(`^${name}`) })).toHaveCount(0);
    await sheet.getByRole("link", { name: /العملاء/ }).click();
    await page.waitForURL((url) => url.pathname === "/admin/customers");
    await expect(sheet).toBeHidden();
    await expect(bar.getByRole("button", { name: /المزيد/ })).toHaveAttribute("data-active", "");
    await noHorizontalScroll(page);
  });

  test("البحث من زر الشريط العلوي يملأ الشاشة، والجرس والحساب أهداف 44", async ({ page }) => {
    await loginStaff(page);
    const header = page.locator("header.adm-bar");
    for (const target of [header.getByRole("button", { name: /ابحث برمز الطلب/ }), header.getByLabel("التنبيهات"), header.getByLabel(/^حسابك:/)]) {
      const r = await target.boundingBox();
      expect(r?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(r?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await header.getByRole("button", { name: /ابحث برمز الطلب/ }).click();
    const dialog = palette(page);
    await expect(dialog).toBeVisible();
    const size = await dialog.boundingBox();
    expect(size?.width).toBe(390);
    await dialog.getByRole("button", { name: "أغلق البحث" }).click();
    await expect(dialog).toBeHidden();
  });
});
