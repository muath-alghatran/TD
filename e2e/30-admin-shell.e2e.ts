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

  test("الشريط العلوي بعرضه: خانة البحث مفرودة، والجرس والحساب في طرف الشريط", async ({ page }) => {
    await loginStaff(page);
    const header = page.locator("header.adm-bar");
    const inner = await header.locator(".adm-bar-in").boundingBox();
    const whole = await header.boundingBox();
    // الشريط كان محشوراً في ثلث عرضه حين طابق اسم صنفه اسم أعمدة الرسوم
    expect(Math.round(inner?.width ?? 0)).toBe(Math.round(whole?.width ?? -1));
    const search = await header.getByRole("button", { name: /ابحث برمز الطلب/ }).boundingBox();
    expect(search?.width ?? 0).toBeGreaterThanOrEqual(400);
    await expect(header.getByText("ابحث برمز الطلب أو الجوال أو رقم التتبع أو القطعة")).toBeVisible();
    // الحساب آخر الشريط (يسار الشاشة في RTL)
    const account = await header.getByLabel(/^حسابك:/).boundingBox();
    expect((account?.x ?? 999) - (whole?.x ?? 0)).toBeLessThanOrEqual(24);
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

test.describe("الآيباد من 768 إلى 1180: قائمة الطلبات لا تمرّر الصفحة أفقياً، ورأس الجدول لا يغطي أول صف", () => {
  for (const width of [768, 820, 1024, 1100, 1180]) {
    test(`العرض ${width}: جدول الطلبات داخل صندوقه، والأدوات والشرائح داخل الشاشة، وأول صف يُضغط`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await loginStaff(page, "/admin/orders");
      const table = page.locator(".adm-dt-table");
      await expect(table).toBeVisible();
      // DataTable يعلّم الصندوق بعد قياسه: ننتظر حتى تثبت الصفحة بلا تمرير أفقي
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: "لا تمرير أفقي" })
        .toBeLessThanOrEqual(0);
      // الأدوات والشرائح لا تتمدد مع الجدول خارج الشاشة
      for (const part of [".adm-dt-tools", ".adm-dt-chips", ".adm-dt-box"]) {
        for (const el of await page.locator(part).all()) {
          const box = await el.boundingBox();
          if (!box) continue;
          expect(box.x, part).toBeGreaterThanOrEqual(0);
          expect(Math.round(box.x + box.width), part).toBeLessThanOrEqual(width);
        }
      }
      // رأس الجدول فوق أول صف لا عليه: الرأس اللاصق داخل صندوق التمرير كان ينزل بارتفاع الشريط ويغطي أول صف
      const head = await table.locator("thead th").first().boundingBox();
      const first = await table.locator("tbody tr").first().boundingBox();
      expect(head && first ? Math.round(head.y + head.height - first.y) : 999, "رأس الجدول لا يغطي أول صف").toBeLessThanOrEqual(1);
      await table.locator("tbody a").first().click({ trial: true, timeout: 5000 });
    });
  }

  test("الجدول الأعرض من مكانه يتمرر داخل صندوقه، والذي يكفيه العرض يبقى رأسه لاصقاً تحت الشريط", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await loginStaff(page, "/admin/orders");
    const box = page.locator(".adm-dt-box");
    await expect(box).toHaveAttribute("data-scroll-x", "");
    expect(await box.evaluate((el) => el.scrollWidth > el.clientWidth), "الجدول يتمرر داخل صندوقه").toBe(true);

    // 1440 لا 1180: بعرض الآيباد يكفي الجدولَ مكانُه أو لا يكفيه حسب أطول خانة في صفوف الصفحة (القرار 375)،
    // وهذا الاختبار عن الرأس اللاصق حين يكفيه العرض، فيُقاس بعرض يكفيه مهما كانت الصفوف
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(box).not.toHaveAttribute("data-scroll-x");
    const th = page.locator(".adm-dt-table thead th").first();
    const sticky = await th.evaluate((el) => {
      const style = getComputedStyle(el);
      return { position: style.position, top: style.top };
    });
    // 64px ارتفاع الشريط العلوي من 768 (--adm-bar-h)
    expect(sticky).toEqual({ position: "sticky", top: "64px" });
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

  test("القوائم المنبثقة (الجرس والحساب والعروض) تفتح كاملة داخل الشاشة", async ({ page }) => {
    await loginStaff(page, "/admin/orders");
    const inside = async (trigger: Locator) => {
      await trigger.click();
      const panel = page.locator("details.adm-pop[open] > .adm-pop-panel");
      await expect(panel).toBeVisible();
      const box = await panel.boundingBox();
      expect(box?.x ?? -1, "طرف اللوحة الأيسر").toBeGreaterThanOrEqual(0);
      expect(Math.round((box?.x ?? 0) + (box?.width ?? 999)), "طرف اللوحة الأيمن").toBeLessThanOrEqual(390);
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
    };
    const header = page.locator("header.adm-bar");
    await inside(header.getByLabel(/^التنبيهات/));
    await inside(header.getByLabel(/^حسابك:/));
    await inside(page.locator(".adm-dt-tools summary"));
    await noHorizontalScroll(page);
  });

  test("صفحة الطلب: الأقسام وجدول البنود داخل الشاشة بلا تمرير أفقي", async ({ page }) => {
    await loginStaff(page, "/admin/orders");
    await page.locator(".adm-dt-link").first().click();
    await page.waitForURL(/\/admin\/orders\/TD-/);
    await expect(page.locator("main#main h1")).toBeVisible();
    await noHorizontalScroll(page);
    for (const section of await page.locator("main#main .adm-sec").all()) {
      const box = await section.boundingBox();
      if (!box) continue;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(Math.round(box.x + box.width)).toBeLessThanOrEqual(390);
    }
  });
});
