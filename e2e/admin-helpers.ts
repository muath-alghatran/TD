import { expect, type Page } from "@playwright/test";
import { Secret, TOTP } from "otpauth";

/**
 * دخول موظفي الاختبار المحليين في اختبارات اللوحة (src/lib/db/local/fixtures.ts — لا يُستورد هنا لأنه
 * server-only). كلمات المرور والسر قيم اختبار محلية للقاعدة في الذاكرة فقط، لا حسابات حقيقية:
 * - leader: القائد، بتطبيق تحقق مسجَّل مسبقاً (السر أدناه) فيُسأل عن الكود بعد كلمة المرور.
 * - supervisor: كل الصلاحيات القابلة للمنح، بلا تطبيق تحقق.
 * - supervisor2: بلا الاسترداد وبلا تعديل المحتوى والكتالوج ورؤية الجوال كاملاً.
 * - newsup: أول دخول، يُطلب منه تغيير كلمة المرور.
 * على رابط معاينة بقاعدة Supabase: E2E_STAFF_<USERNAME>_PASSWORD وE2E_LEADER_TOTP_SECRET.
 */
export type LocalStaffUser = "leader" | "supervisor" | "supervisor2" | "newsup";

/** نفس LOCAL_LEADER_TOTP_SECRET في src/lib/db/local/fixtures.ts */
const LOCAL_LEADER_TOTP = "ORSC23DPMNQWYLLMMVQWIZLSFV2G65DQ";

export function staffPassword(user: LocalStaffUser): string {
  return process.env[`E2E_STAFF_${user.toUpperCase()}_PASSWORD`] ?? `local-test-${user}`;
}

/** كود تطبيق التحقق الحالي للقائد */
export function leaderTotp(at: number = Date.now()): string {
  const secret = process.env.E2E_LEADER_TOTP_SECRET ?? LOCAL_LEADER_TOTP;
  return new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30, algorithm: "SHA1" }).generate({ timestamp: at });
}

/**
 * يدخل من /admin/login ويكمل ما بعده: تطبيق التحقق للقائد، وتغيير كلمة المرور لأول دخول (newPassword).
 * ينتهي في next (الافتراضي /admin) وفيه h1 الصفحة.
 */
export async function loginStaff(page: Page, user: LocalStaffUser, opts: { next?: string; newPassword?: string } = {}): Promise<void> {
  const next = opts.next ?? "/admin";
  await page.goto(`/admin/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("اسم المستخدم").fill(user);
  await page.getByLabel("كلمة المرور").fill(staffPassword(user));
  await page.getByRole("button", { name: /دخول اللوحة/ }).click();

  await page.waitForURL((url) => url.pathname !== "/admin/login");
  if (new URL(page.url()).pathname === "/admin/mfa") {
    await page.getByRole("textbox", { name: "الرقم الأول" }).click();
    await page.keyboard.type(leaderTotp());
    await page.waitForURL((url) => url.pathname !== "/admin/mfa");
  }
  if (new URL(page.url()).pathname === "/admin/password") {
    if (!opts.newPassword) throw new Error(`«${user}» يحتاج تغيير كلمة المرور: مرّر newPassword`);
    await page.getByLabel("كلمة المرور الجديدة").fill(opts.newPassword);
    await page.getByLabel("أكّد كلمة المرور").fill(opts.newPassword);
    await page.getByRole("button", { name: /احفظ كلمة المرور وكمّل/ }).click();
  }
  await page.waitForURL((url) => `${url.pathname}${url.search}` === next || url.pathname === next.split("?")[0]);
  await expect(page.locator("main#main h1")).toBeVisible();
}

/**
 * يختار «توصيل لمدينتك» في الدفع بالنقر على بطاقته: الراديو نفسه مخفي بصرياً (sr-only) والنقر القسري عليه
 * لا يغيّر حالته، فالنقر على النص هو ما يفعله العميل.
 */
export async function chooseShipDelivery(page: Page): Promise<void> {
  const radio = page.getByRole("radio", { name: /توصيل لمدينتك/ });
  await expect(async () => {
    await page.getByText("توصيل لمدينتك", { exact: true }).first().click();
    await expect(radio).toBeChecked({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
}

/** صورة PNG صغيرة صالحة للرفع */
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

export const JAZAN_VIN = "JTMHV05J604123456";

/**
 * يعتمد الطلب (توصيل: المبلغ كامل بخانة محسوبة) ثم يؤكد دفعه برقم مرجع ثم يطابق كل قطعة ثم يبدأ التجهيز،
 * من صفحة الطلب في اللوحة. يرجع المبلغ المعروض في نافذة الاعتماد.
 */
export async function approvePayMatchPrepare(admin: Page, code: string, reference: string): Promise<void> {
  await admin.goto(`/admin/orders/${code}`);
  await admin.getByRole("button", { name: "اعتمد الطلب", exact: true }).click();
  const approve = admin.getByRole("dialog", { name: new RegExp(`اعتمد الطلب ${code}`) });
  await approve.getByRole("button", { name: /^اعتمد الطلب بمبلغ/ }).click();
  await expect(approve).toBeHidden();
  await expect(admin.getByRole("button", { name: "اعتمد الطلب", exact: true })).toHaveCount(0);

  await admin.getByRole("button", { name: "أكّد الدفع", exact: true }).click();
  const pay = admin.getByRole("dialog", { name: new RegExp(`أكّد دفع الطلب ${code}`) });
  await pay.getByLabel("رقم المرجع").fill(reference);
  await pay.getByRole("button", { name: "أكّد الدفع", exact: true }).click();
  await expect(pay).toBeHidden();
  await expect(admin.getByRole("button", { name: "أكّد الدفع", exact: true })).toHaveCount(0);

  // مطابقة كل قطعة برقمها
  const forms = admin.getByRole("button", { name: "احفظ المطابقة" });
  const count = await forms.count();
  for (let i = 0; i < count; i++) {
    const row = admin.locator("tr", { has: admin.getByRole("button", { name: "احفظ المطابقة" }) }).first();
    await row.getByLabel("رقم القطعة المعتمد").fill(`PN-${reference}-${i + 1}`);
    await row.getByRole("button", { name: "احفظ المطابقة" }).click();
    await expect(forms).toHaveCount(count - i - 1);
  }

  await admin.getByRole("button", { name: "جهّز الطلب", exact: true }).click();
  const prep = admin.getByRole("dialog", { name: new RegExp(`جهّز الطلب ${code}`) });
  await prep.getByRole("button", { name: "ابدأ التجهيز" }).click();
  await expect(prep).toBeHidden();
  await expect(admin.getByRole("button", { name: "جهّز الطلب", exact: true })).toHaveCount(0);
}

/**
 * الصفحة التي ليست لصلاحية الحساب: صفحة «الصفحة غير متاحة» بلا محتوى القسم. الحالة قد تكون 200 لأن صفحات
 * لها loading.tsx يبدأ بثها قبل notFound() (لا يتسرب منها شيء)، فيُفحص المحتوى لا الحالة.
 */
export async function expectUnavailable(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: "الصفحة غير متاحة" }), path).toBeVisible();
}
